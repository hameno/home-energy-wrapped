const list = (x) => (x == null ? [] : [x].flat());
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Settings as JSON, for example {"dailySolar": ["Roof"], "car": "Wallbox", "groups": {"heat pump": ["Compressor", "Fan"]}}. */
export function parseSettings(text) {
  const settings = text?.trim() ? JSON.parse(text) : {};
  return { dailySolar: list(settings.dailySolar), car: settings.car || null, groups: settings.groups ?? {} };
}

/**
 * Which statistics the cards need, from the settings of the Energy dashboard.
 * Older versions of Home Assistant keep several meters in one grid source, as flow_from and flow_to.
 */
export function readSources(prefs, settings, log = () => {}) {
  const sources = prefs.energy_sources ?? [];
  const of = (type) => sources.filter((s) => s.type === type);
  const named = (id, name) => ({ id, name: name || null });
  const find = (from, wanted, what) => {
    const found = from.find((s) => s.id === wanted || (s.name && same(s.name, wanted)));
    if (!found) log(`Settings: the Energy dashboard has no ${what} "${wanted}"`);
    return found;
  };

  const solar = of('solar').map((s) => named(s.stat_energy_from, s.name));
  const chosen = settings.dailySolar.map((name) => find(solar, name, 'solar source')).filter(Boolean);
  const imports = of('grid').flatMap((g) => g.flow_from ?? g).filter((g) => g.stat_energy_from);
  const devices = (prefs.device_consumption ?? []).map((d) => named(d.stat_consumption, d.name));
  const groups = new Map();
  for (const [label, members] of Object.entries(settings.groups)) {
    for (const name of list(members)) {
      const device = find(devices, name, 'device');
      if (device) groups.set(device.id, label);
    }
  }

  return {
    solar,
    dailySolar: chosen.length ? chosen : solar,
    imports: imports.map((g) => ({ id: g.stat_energy_from, priceId: g.entity_energy_price ?? null, price: g.number_energy_price ?? null })),
    exports: of('grid').flatMap((g) => g.flow_to ?? g).map((g) => g.stat_energy_to).filter(Boolean),
    charge: of('battery').map((b) => b.stat_energy_to).filter(Boolean),
    discharge: of('battery').map((b) => b.stat_energy_from).filter(Boolean),
    car: (settings.car && find(devices, settings.car, 'device')?.id) || null,
    devices: devices.map(({ id, name }) => ({ id, name: groups.get(id) ?? name ?? id })),
  };
}

/** The statistics to load: energy per hour, and the average price per hour. */
export function statisticIds({ solar, imports, exports, charge, discharge, devices }) {
  const ids = [...solar, ...imports, ...devices].map((s) => s.id).concat(exports, charge, discharge);
  return { energy: [...new Set(ids)], price: [...new Set(imports.map((s) => s.priceId).filter(Boolean))] };
}
