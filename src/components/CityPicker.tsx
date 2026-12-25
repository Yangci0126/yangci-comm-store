import { useEffect, useMemo, useState } from 'react'
import { Check, Search } from 'pixelarticons/react'
import { CITIES, POPULAR_CITY_CODES, searchCities, type City } from '../lib/cities'
import { PixelModal } from './PixelModal'

interface CityPickerProps {
  open: boolean
  selectedCode?: string | null
  onClose: () => void
  onSelect: (city: City) => void
}

export function CityPicker({ open, selectedCode, onClose, onSelect }: CityPickerProps) {
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (open) setQuery('')
  }, [open])

  const results = useMemo(() => searchCities(query), [query])
  const popular = useMemo(
    () => POPULAR_CITY_CODES.map((code) => results.find((city) => city.code === code)).filter((city): city is City => Boolean(city)),
    [results],
  )
  const trimmed = query.trim()

  function choose(city: City) {
    onSelect(city)
    onClose()
  }

  return (
    <PixelModal
      open={open}
      onClose={onClose}
      eyebrow="CITY PICKER"
      title="你在哪座城市？"
      size="large"
    >
      <div className="city-picker">
        <label className="search-box city-search">
          <Search width={20} height={20} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索城市或省份，例如：杭州、广东"
            aria-label="搜索城市或省份"
            autoComplete="off"
          />
        </label>
        {!trimmed ? (
          <div className="city-popular">
            <p className="city-group-label">大家常去的地方</p>
            <div className="city-popular-grid">
              {popular.map((city) => (
                <button
                  key={city.code}
                  type="button"
                  className={`city-chip ${selectedCode === city.code ? 'is-selected' : ''}`}
                  onClick={() => choose(city)}
                >
                  {selectedCode === city.code ? <Check width={15} height={15} /> : null}
                  {city.name}
                </button>
              ))}
            </div>
            <p className="city-group-label">
              全部收录城市 <small>{results.length} 座</small>
            </p>
          </div>
        ) : (
          <p className="city-result-count" role="status">
            {results.length > 0 ? `找到 ${results.length} 座城市` : '一座城也没找到'}
          </p>
        )}
        {results.length === 0 ? (
          <div className="city-empty">
            <p>试试去掉“市 / 州”后缀，或输入省份名称。</p>
            <small>目前收录了中国大陆地级市、港澳台主要城市，共 {CITIES.length} 座。</small>
          </div>
        ) : (
          <div className="city-result-list" role="listbox" aria-label="城市列表">
            {results.map((city) => (
              <button
                key={city.code}
                type="button"
                role="option"
                aria-selected={selectedCode === city.code}
                className={`city-option ${selectedCode === city.code ? 'is-selected' : ''}`}
                onClick={() => choose(city)}
              >
                <span className="city-option-name">{city.name}</span>
                <span className="city-option-province">{city.province}</span>
                {selectedCode === city.code ? <Check width={18} height={18} /> : null}
              </button>
            ))}
          </div>
        )}
      </div>
    </PixelModal>
  )
}
