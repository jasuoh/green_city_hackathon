import { Buildings } from "./map/layers/Buildings";
import { Danger } from "./map/layers/Danger";
import { Shadows } from "./map/layers/Shadows";
import { MapView } from "./map/MapView";

/** Today in Heilbronn as YYYY-MM-DD. */
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(
    new Date(),
  );

// The map with its layers until the shell (#28) adds the panel, the state and the switches;
// until then: light theme, all layers on, shadows for today 15:00 (the shell's defaults).
function App() {
  const theme = "light";
  return (
    <MapView theme={theme}>
      <Shadows visible theme={theme} time={`${today()}T15:00`} />
      <Danger visible theme={theme} />
      <Buildings visible theme={theme} />
    </MapView>
  );
}

export default App;
