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
import type { TreePlacement } from "./treeModels";

const MODEL_URL = `${import.meta.env.BASE_URL}models/tree.fbx`;

export type TreeLayer = CustomLayerInterface & {
  setTrees(trees: TreePlacement[]): void;
  setColors(crown: string, trunk: string): void;
  setVisible(visible: boolean): void;
};

/**
 * The model's two meshes as unit geometries: ground at 0, the crown 1 wide, the whole tree 1 high,
 * Z up (east, north, up in metres once an instance scales it to the tree).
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
  // "Cylinder" is the trunk with its branches, "Icosphere" the crown
  const { Cylinder: trunkMesh, Icosphere: crownMesh } = meshes;
  if (!trunkMesh || !crownMesh) throw new Error("tree.fbx: meshes missing");
  const crownBox = new Box3().setFromObject(crownMesh);
  const trunkBox = new Box3().setFromObject(trunkMesh);
  const width =
    (crownBox.max.x - crownBox.min.x + crownBox.max.z - crownBox.min.z) / 2;
  const height = crownBox.max.y; // the model's ground is y = 0
  const cx = (trunkBox.min.x + trunkBox.max.x) / 2;
  const cz = (trunkBox.min.z + trunkBox.max.z) / 2;
  const unit = new Matrix4()
    .makeRotationX(Math.PI / 2) // Y up → Z up
    .multiply(new Matrix4().makeScale(1 / width, 1 / height, 1 / width))
    .multiply(new Matrix4().makeTranslation(-cx, 0, -cz));
  const geometry = (m: Mesh) =>
    m.geometry.clone().applyMatrix4(m.matrixWorld).applyMatrix4(unit);
  return { trunk: geometry(trunkMesh), crown: geometry(crownMesh) };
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
  let visible = true;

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
        place.scale.set(t.crownD, t.crownD, t.height);
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
      });
      scene.add(mesh);
      meshes.push(mesh);
    }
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

    setColors(crown, trunk) {
      materials.crown.color.set(crown);
      materials.trunk.color.set(trunk);
      map?.triggerRepaint();
    },

    setVisible(next) {
      visible = next;
      map?.triggerRepaint();
    },
  };
}
