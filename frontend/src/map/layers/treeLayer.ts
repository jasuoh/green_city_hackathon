// The 3D trees: the low-poly tree model (public/models/tree.fbx) drawn once per tree with three.js
// instancing, as a MapLibre custom layer that shares the depth buffer with the 3D buildings.
// Loaded lazily (Trees.tsx), so three.js stays out of the start bundle.
import type { CustomLayerInterface, Map as MapLibreMap } from "maplibre-gl";
import { MercatorCoordinate } from "maplibre-gl";
import {
  AmbientLight,
  Box3,
  type BufferGeometry,
  Camera,
  Color,
  DirectionalLight,
  InstancedMesh,
  Matrix4,
  type Mesh,
  MeshLambertMaterial,
  Object3D,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { CROWN_BOTTOM, type TreePlacement } from "./treeModels";

const MODEL_URL = `${import.meta.env.BASE_URL}models/tree.fbx`;

export type TreeLayer = CustomLayerInterface & {
  setTrees(trees: TreePlacement[]): void;
  /** Crown colours (each tree takes `crowns[hue]`, or the only one), trunk, crown opacity. */
  setColors(crowns: string[], trunk: string, opacity: number): void;
  setVisible(visible: boolean): void;
};

/**
 * The model's two meshes as unit geometries, Z up (east, north, up in metres once an instance
 * scales them to the tree): ground at 0, the crown 1 wide and centred on the tree, from
 * CROWN_BOTTOM to 1 high, as in the shadow model, so each tree stands over its own shadow's origin.
 * The trunk's foot is 1 wide and centred on the tree, so an instance scales it to `trunkD`.
 */
async function loadModel(): Promise<{
  trunk: BufferGeometry;
  crown: BufferGeometry;
}> {
  const model = await new FBXLoader().loadAsync(MODEL_URL);
  model.updateMatrixWorld(true);
  const meshes: Record<string, Mesh> = {};
  model.traverse((o) => {
    if ((o as Mesh).isMesh) meshes[o.name] = o as Mesh;
  });
  // "Cylinder" is the trunk with its branches, "Icosphere" the crown; the model's ground is y = 0
  const { Cylinder: trunkMesh, Icosphere: crownMesh } = meshes;
  if (!trunkMesh || !crownMesh) throw new Error("tree.fbx: meshes missing");
  const crown = new Box3().setFromObject(crownMesh);
  const trunkTop = new Box3().setFromObject(trunkMesh).max.y;
  // the foot: the trunk below its first branches (the lowest quarter of the mesh)
  const foot = new Box3();
  const v = new Vector3();
  const pos = trunkMesh.geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(trunkMesh.matrixWorld);
    if (v.y >= 0 && v.y <= trunkTop / 4) foot.expandByPoint(v);
  }
  const across = (b: Box3) => (b.max.x - b.min.x + b.max.z - b.min.z) / 2;
  const centre = (b: Box3) => b.getCenter(new Vector3());
  // model height of the crown → CROWN_BOTTOM..1
  const up = (y: number) =>
    CROWN_BOTTOM +
    ((y - crown.min.y) / (crown.max.y - crown.min.y)) * (1 - CROWN_BOTTOM);
  // `across` wide and centred at `at` → 1 wide on the tree; model bottom..top → from..to
  const unit = (
    at: Box3,
    bottom: number,
    top: number,
    from: number,
    to: number,
  ) => {
    const c = centre(at);
    return new Matrix4()
      .makeRotationX(Math.PI / 2) // Y up → Z up
      .multiply(new Matrix4().makeTranslation(0, from, 0))
      .multiply(
        new Matrix4().makeScale(
          1 / across(at),
          (to - from) / (top - bottom),
          1 / across(at),
        ),
      )
      .multiply(new Matrix4().makeTranslation(-c.x, -bottom, -c.z));
  };
  const geometry = (m: Mesh, u: Matrix4) =>
    m.geometry.clone().applyMatrix4(m.matrixWorld).applyMatrix4(u);
  // the trunk keeps its ground and reaches as far into the crown as before
  const trunk = geometry(trunkMesh, unit(foot, 0, trunkTop, 0, up(trunkTop)));
  // the model's trunk starts below its ground: cut at 0, or it shows below the foot when tilted
  const z = trunk.getAttribute("position");
  for (let i = 0; i < z.count; i++) z.setZ(i, Math.max(0, z.getZ(i)));
  trunk.computeVertexNormals();
  return {
    trunk,
    crown: geometry(
      crownMesh,
      unit(crown, crown.min.y, crown.max.y, up(crown.min.y), 1),
    ),
  };
}

/** The 3D trees around `origin` [lon, lat], drawn from `minZoom`. */
export function createTreeLayer(
  id: string,
  origin: [number, number],
  minZoom: number,
): TreeLayer {
  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 1.9));
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(-0.6, -1, 1.8); // from the south-west, high
  scene.add(sun);
  const camera = new Camera();
  const materials = {
    crown: new MeshLambertMaterial({ flatShading: true }),
    trunk: new MeshLambertMaterial({ flatShading: true }),
  };
  // metres east/north/up around the origin → MapLibre's mercator world (y points south)
  const anchor = MercatorCoordinate.fromLngLat(origin, 0);
  const s = anchor.meterInMercatorCoordinateUnits();
  const toWorld = new Matrix4()
    .makeTranslation(anchor.x, anchor.y, anchor.z)
    .scale(new Vector3(s, -s, s));

  let map: MapLibreMap | undefined;
  let renderer: WebGLRenderer | undefined;
  let model: { trunk: BufferGeometry; crown: BufferGeometry } | undefined;
  let meshes: InstancedMesh[] = [];
  let trees: TreePlacement[] = [];
  let crownColors = [new Color(0x3f8f4a)];
  let visible = true;

  // the crown material stays white: the instance colour is the crown's colour
  const paintCrowns = () => {
    const crowns = meshes[1];
    if (!crowns) return;
    trees.forEach((t, i) =>
      crowns.setColorAt(i, crownColors[t.hue % crownColors.length]),
    );
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  };

  const rebuild = () => {
    for (const m of meshes) {
      scene.remove(m);
      m.dispose();
    }
    meshes = [];
    if (!model || trees.length === 0) return;
    const place = new Object3D();
    for (const part of ["trunk", "crown"] as const) {
      const mesh = new InstancedMesh(
        model[part],
        materials[part],
        trees.length,
      );
      mesh.frustumCulled = false; // the camera matrix is MapLibre's, not three's
      trees.forEach((t, i) => {
        place.position.set(t.east, t.north, 0);
        place.rotation.set(0, 0, t.turn);
        const across = part === "trunk" ? t.trunkD : t.crownD;
        place.scale.set(across, across, t.height);
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
      });
      scene.add(mesh);
      meshes.push(mesh);
    }
    paintCrowns();
    map?.triggerRepaint();
  };

  return {
    id,
    type: "custom",
    renderingMode: "3d",

    onAdd(m, gl) {
      map = m;
      renderer = new WebGLRenderer({
        canvas: m.getCanvas(),
        context: gl as WebGL2RenderingContext,
        antialias: true,
      });
      renderer.autoClear = false;
      loadModel()
        .then((loaded) => {
          model = loaded;
          rebuild();
        })
        .catch((e: unknown) => console.warn("tree model:", e));
    },

    onRemove() {
      for (const m of meshes) m.dispose();
      model?.trunk.dispose();
      model?.crown.dispose();
      materials.crown.dispose();
      materials.trunk.dispose();
      map = undefined;
      renderer = undefined;
    },

    render(_gl, { defaultProjectionData }) {
      if (!renderer || !map || !visible || meshes.length === 0) return;
      if (map.getZoom() < minZoom) return;
      camera.projectionMatrix
        .fromArray(defaultProjectionData.mainMatrix as unknown as number[]) // mercator 0..1 → clip
        .multiply(toWorld);
      renderer.resetState();
      renderer.render(scene, camera);
    },

    setTrees(next) {
      trees = next;
      rebuild();
    },

    setColors(crowns, trunk, opacity) {
      crownColors = crowns.map((c) => new Color(c));
      paintCrowns();
      materials.crown.opacity = opacity;
      materials.crown.transparent = opacity < 1;
      materials.trunk.color.set(trunk);
      map?.triggerRepaint();
    },

    setVisible(next) {
      visible = next;
      map?.triggerRepaint();
    },
  };
}
