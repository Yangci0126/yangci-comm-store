// Regenerates the offline city list used by the city picker and "use my location".
// Source: @geotoolcn/core (MIT), city-level names and centre coordinates derived
// from DataV.GeoAtlas. See NOTICE.md for attribution details.
import { getAdministrativeTree, getRegion, listRegions } from '@geotoolcn/core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outFile = resolve(root, 'src/data/china-cities.json')

const tree = getAdministrativeTree()
const byCode = new Map(listRegions('city').map((city) => [city.code, city]))
const rows = []

for (const province of tree) {
  if (province.value === '710000') continue
  for (const child of province.children ?? []) {
    // The upstream city table omits the four direct-administered
    // municipalities; their province-level records carry the centre point.
    const city =
      byCode.get(child.value) ??
      (child.value === province.value ? getRegion(child.value) : undefined)
    if (!city || typeof city.latitude !== 'number' || typeof city.longitude !== 'number') continue
    rows.push({
      code: city.code,
      name: city.name,
      province: province.label,
      lat: Number(city.latitude.toFixed(5)),
      lng: Number(city.longitude.toFixed(5)),
    })
  }
}

// The upstream city table does not include Taiwan; these extra city-centre
// points keep the picker useful there too. (The two SARs come through the
// province-level fallback above.)
const extra = [
  { code: '710100', name: '台北市', province: '台湾省', lat: 25.033, lng: 121.5654 },
  { code: '710200', name: '新北市', province: '台湾省', lat: 25.0169, lng: 121.4628 },
  { code: '710300', name: '桃园市', province: '台湾省', lat: 24.9937, lng: 121.301 },
  { code: '710400', name: '台中市', province: '台湾省', lat: 24.1477, lng: 120.6736 },
  { code: '710500', name: '台南市', province: '台湾省', lat: 22.9999, lng: 120.227 },
  { code: '710600', name: '高雄市', province: '台湾省', lat: 22.6273, lng: 120.3014 },
  { code: '710700', name: '基隆市', province: '台湾省', lat: 25.1276, lng: 121.7392 },
  { code: '710800', name: '新竹市', province: '台湾省', lat: 24.8138, lng: 120.9675 },
  { code: '710900', name: '嘉义市', province: '台湾省', lat: 23.4801, lng: 120.4491 },
  { code: '711000', name: '花莲县', province: '台湾省', lat: 23.9911, lng: 121.6112 },
  { code: '711100', name: '台东县', province: '台湾省', lat: 22.7554, lng: 121.15 },
  { code: '711200', name: '宜兰县', province: '台湾省', lat: 24.7021, lng: 121.7378 },
  { code: '711300', name: '南投县', province: '台湾省', lat: 23.9609, lng: 120.9719 },
  { code: '711400', name: '彰化县', province: '台湾省', lat: 24.0756, lng: 120.544 },
  { code: '711500', name: '屏东县', province: '台湾省', lat: 22.5519, lng: 120.5487 },
]
rows.push(...extra)
rows.sort((a, b) => a.province.localeCompare(b.province, 'zh-CN') || a.name.localeCompare(b.name, 'zh-CN'))

mkdirSync(dirname(outFile), { recursive: true })
writeFileSync(outFile, JSON.stringify(rows) + '\n', 'utf8')
console.log(`Wrote ${rows.length} cities to ${outFile}`)
