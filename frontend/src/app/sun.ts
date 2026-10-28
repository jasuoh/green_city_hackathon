// Sun position in the browser (NOAA solar position approximation), so "Automatisch" can turn
// dark before a route is loaded and the 3D trees can cast their trunks' shadows. Within about
// 0.5° of pvlib in the backend; no refraction.
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** UTC milliseconds of a Europe/Berlin wall-clock time "YYYY-MM-DDTHH:MM" (CET or CEST). */
function berlinToUtc(localTime: string): number {
  const asUtc = Date.parse(`${localTime}:00Z`);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(asUtc);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const wall = Date.parse(
    `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`,
  );
  return asUtc - (wall - asUtc); // subtract the zone offset (+1 h or +2 h)
}

export type SunPosition = {
  elevation: number; // degrees above the horizon; negative at night
  azimuth: number; // degrees clockwise from north
};

/** Position of the sun at a Europe/Berlin wall-clock time at [lon, lat]. */
export function sunPosition(
  localTime: string,
  lon: number,
  lat: number,
): SunPosition {
  const utc = berlinToUtc(localTime);
  const jc = (utc / 86400000 + 2440587.5 - 2451545) / 36525; // Julian century
  const meanLong = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360;
  const meanAnom = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const ecc = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const centre =
    Math.sin(rad(meanAnom)) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    Math.sin(rad(2 * meanAnom)) * (0.019993 - 0.000101 * jc) +
    Math.sin(rad(3 * meanAnom)) * 0.000289;
  const omega = 125.04 - 1934.136 * jc;
  const appLong = meanLong + centre - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const meanObliq =
    23 +
    (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const obliq = meanObliq + 0.00256 * Math.cos(rad(omega));
  const decl = Math.asin(Math.sin(rad(obliq)) * Math.sin(rad(appLong)));
  const y = Math.tan(rad(obliq / 2)) ** 2;
  const L = rad(meanLong);
  const M = rad(meanAnom);
  const eqTime =
    4 *
    deg(
      y * Math.sin(2 * L) -
        2 * ecc * Math.sin(M) +
        4 * ecc * y * Math.sin(M) * Math.cos(2 * L) -
        0.5 * y * y * Math.sin(4 * L) -
        1.25 * ecc * ecc * Math.sin(2 * M),
    ); // minutes
  const minutes = (((utc / 60000) % 1440) + 1440) % 1440;
  const solarTime = (((minutes + eqTime + 4 * lon) % 1440) + 1440) % 1440;
  const hourAngle = rad(solarTime / 4 - 180);
  const cosZenith =
    Math.sin(rad(lat)) * Math.sin(decl) +
    Math.cos(rad(lat)) * Math.cos(decl) * Math.cos(hourAngle);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith)));
  const cosAzimuth =
    (Math.sin(rad(lat)) * Math.cos(zenith) - Math.sin(decl)) /
    (Math.cos(rad(lat)) * Math.sin(zenith));
  const fromSouth = deg(Math.acos(Math.min(1, Math.max(-1, cosAzimuth))));
  return {
    elevation: 90 - deg(zenith),
    azimuth: hourAngle > 0 ? 180 + fromSouth : 180 - fromSouth, // afternoon: west of south
  };
}

/** Elevation of the sun in degrees above the horizon; negative at night. */
export function sunElevation(
  localTime: string,
  lon: number,
  lat: number,
): number {
  return sunPosition(localTime, lon, lat).elevation;
}
