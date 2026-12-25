import { AVATAR_SPRITES } from '../sprites/avatarSprites'
import { MODE_SPRITES } from '../sprites/modeSprites'
import { PixelSprite } from './PixelSprite'

const O = '#473043'
const CREAM = '#fff3db'
const PINK = '#ff6b8a'
const YELLOW = '#ffd36b'
const BLUE = '#71c7ec'
const LIGHT_BLUE = '#c3e8fa'

/**
 * The little shop on the corner — drawn as crisp SVG blocks and garnished
 * with the same pixel sprites used inside the app.
 */
export function StoreScene({ className = '' }: { className?: string }) {
  const awningColors = [PINK, CREAM, PINK, CREAM, PINK, CREAM, PINK, CREAM]
  return (
    <div className={`store-scene ${className}`} aria-hidden="true">
      <svg viewBox="0 0 240 160" shapeRendering="crispEdges" className="store-scene-svg">
        {/* sky decorations */}
        <rect x="14" y="22" width="34" height="7" fill="#fffaf0" />
        <rect x="20" y="17" width="22" height="6" fill="#fffaf0" />
        <rect x="29" y="12" width="12" height="6" fill="#fffaf0" />
        <rect x="9" y="29" width="46" height="4" fill="#fffaf0" />
        <rect x="195" y="20" width="16" height="16" fill={YELLOW} />
        <rect x="201" y="12" width="4" height="5" fill={YELLOW} />
        <rect x="201" y="39" width="4" height="5" fill={YELLOW} />
        <rect x="187" y="26" width="5" height="4" fill={YELLOW} />
        <rect x="214" y="26" width="5" height="4" fill={YELLOW} />
        <rect x="188" y="16" width="4" height="3" fill="#ffe6a3" />
        <rect x="214" y="39" width="4" height="3" fill="#ffe6a3" />

        {/* far hills */}
        <path d="M0 112 H22 V104 H44 V96 H66 V106 H92 V120 H0Z" fill="#c9e9d5" />
        <path d="M148 118 V108 H168 V98 H192 V88 H218 V98 H240 V130 H148Z" fill="#c9e9d5" />
        <rect x="26" y="102" width="6" height="4" fill="#b4dfc5" />
        <rect x="178" y="96" width="9" height="5" fill="#b4dfc5" />
        <rect x="207" y="106" width="8" height="5" fill="#b4dfc5" />

        {/* trees behind the shop */}
        <rect x="43" y="106" width="5" height="23" fill="#7c5a48" />
        <rect x="34" y="86" width="23" height="21" fill="#6fbf94" />
        <rect x="38" y="80" width="15" height="8" fill="#8cd6aa" />
        <rect x="39" y="90" width="5" height="4" fill="#a8e2ba" />
        <rect x="49" y="97" width="4" height="4" fill="#59a97f" />
        <rect x="198" y="107" width="5" height="22" fill="#7c5a48" />
        <rect x="189" y="91" width="23" height="19" fill="#6fbf94" />
        <rect x="193" y="85" width="15" height="8" fill="#8cd6aa" />
        <rect x="194" y="94" width="4" height="4" fill="#a8e2ba" />
        <rect x="204" y="102" width="4" height="4" fill="#59a97f" />

        {/* ground + pavement */}
        <rect x="0" y="130" width="240" height="30" fill="#a9ddc0" />
        <rect x="0" y="137" width="240" height="3" fill="#8cc9aa" />
        <rect x="52" y="130" width="136" height="8" fill="#f5e5c8" />
        <rect x="52" y="136" width="136" height="2" fill={O} />
        <rect x="8" y="144" width="10" height="3" fill="#8cc9aa" />
        <rect x="30" y="151" width="5" height="3" fill="#8cc9aa" />
        <rect x="84" y="147" width="7" height="3" fill="#8cc9aa" />
        <rect x="176" y="150" width="8" height="3" fill="#8cc9aa" />
        <rect x="220" y="143" width="6" height="3" fill="#8cc9aa" />
        <rect x="62" y="143" width="4" height="4" fill={PINK} />
        <rect x="63" y="141" width="2" height="2" fill={YELLOW} />
        <rect x="151" y="151" width="4" height="4" fill={YELLOW} />
        <rect x="146" y="153" width="2" height="3" fill="#69b88d" />
        <rect x="157" y="152" width="2" height="2" fill="#69b88d" />

        {/* store body */}
        <rect x="58" y="63" width="124" height="70" fill={O} />
        <rect x="61" y="66" width="118" height="64" fill={CREAM} />
        <rect x="61" y="126" width="118" height="4" fill="#f1d8b8" />
        <rect x="61" y="66" width="5" height="64" fill="#f7e3c5" />

        {/* signboard */}
        <rect x="67" y="36" width="106" height="27" fill={O} />
        <rect x="70" y="39" width="100" height="21" fill={YELLOW} />
        <rect x="70" y="39" width="100" height="3" fill="#ffe4a4" />
        <rect x="70" y="57" width="100" height="3" fill="#f2b651" />
        <text
          x="120"
          y="51"
          textAnchor="middle"
          fill={O}
          fontSize="8.2"
          fontWeight="700"
          fontFamily="'Fusion Pixel 12px Proportional SC', 'Microsoft YaHei', sans-serif"
          letterSpacing="0.2"
        >
          YangCi的通讯便利店
        </text>
        <text
          x="120"
          y="57.2"
          textAnchor="middle"
          fill="#8a5a2c"
          fontSize="3.1"
          fontFamily="'Press Start 2P', monospace"
        >
          COMMS STORE · OPEN 24H
        </text>

        {/* striped awning */}
        <rect x="54" y="62" width="132" height="18" fill={O} />
        {awningColors.map((color, index) => (
          <g key={index}>
            <rect x={57 + index * 16} y={65} width={16} height={11} fill={color} />
            <rect
              x={57 + index * 16 + 2}
              y={76}
              width={12}
              height={3}
              fill={color}
            />
          </g>
        ))}
        <rect x="57" y="66" width="126" height="1" fill="#ffe3d2" opacity="0.35" />
        <rect x="54" y="79" width="132" height="2" fill={O} />

        {/* windows */}
        <rect x="68" y="88" width="29" height="26" fill={O} />
        <rect x="71" y="91" width="23" height="20" fill={LIGHT_BLUE} />
        <rect x="71" y="91" width="23" height="4" fill="#dff4ff" />
        <rect x="81" y="91" width="2" height="20" fill={O} />
        <rect x="71" y="101" width="23" height="2" fill={O} />
        <rect x="74" y="105" width="5" height="6" fill={PINK} />
        <rect x="75" y="104" width="3" height="2" fill="#fff8eb" />
        <rect x="87" y="106" width="4" height="5" fill="#ffb454" />
        <rect x="144" y="88" width="29" height="26" fill={O} />
        <rect x="147" y="91" width="23" height="20" fill={LIGHT_BLUE} />
        <rect x="147" y="91" width="23" height="4" fill="#dff4ff" />
        <rect x="157" y="91" width="2" height="20" fill={O} />
        <rect x="147" y="101" width="23" height="2" fill={O} />
        <rect x="150" y="106" width="4" height="5" fill="#ffd36b" />
        <rect x="162" y="104" width="5" height="7" fill="#9ce0c3" />
        <rect x="163" y="103" width="3" height="2" fill="#fff8eb" />

        {/* flower boxes */}
        <rect x="66" y="114" width="33" height="8" fill={O} />
        <rect x="68" y="115" width="29" height="5" fill={PINK} />
        <rect x="71" y="112" width="5" height="4" fill="#69b88d" />
        <rect x="73" y="110" width="3" height="3" fill={YELLOW} />
        <rect x="84" y="112" width="5" height="4" fill="#69b88d" />
        <rect x="86" y="110" width="3" height="3" fill="#fff8eb" />
        <rect x="142" y="114" width="33" height="8" fill={O} />
        <rect x="144" y="115" width="29" height="5" fill={PINK} />
        <rect x="147" y="112" width="5" height="4" fill="#69b88d" />
        <rect x="149" y="110" width="3" height="3" fill={YELLOW} />
        <rect x="160" y="112" width="5" height="4" fill="#69b88d" />
        <rect x="162" y="110" width="3" height="3" fill="#fff8eb" />

        {/* door */}
        <rect x="106" y="90" width="32" height="43" fill={O} />
        <rect x="109" y="93" width="26" height="37" fill={BLUE} />
        <rect x="112" y="96" width="20" height="15" fill={LIGHT_BLUE} />
        <rect x="112" y="96" width="20" height="3" fill="#e5f6ff" />
        <rect x="122" y="96" width="2" height="15" fill={O} />
        <rect x="130" y="115" width="3" height="4" fill={YELLOW} />
        <rect x="113" y="126" width="22" height="3" fill="#4f9cc0" />
        <rect x="104" y="131" width="36" height="4" fill="#e8b779" />
        <rect x="104" y="131" width="36" height="1" fill={O} />
        <rect x="103" y="134" width="38" height="2" fill={O} />

        {/* little welcome mat */}
        <rect x="98" y="137" width="48" height="6" fill={O} />
        <rect x="101" y="137" width="42" height="4" fill={PINK} />
        <rect x="110" y="139" width="24" height="1" fill="#ffd2dc" />

        {/* mailbox */}
        <rect x="14" y="103" width="30" height="4" fill={O} />
        <rect x="17" y="99" width="24" height="5" fill={PINK} />
        <rect x="17" y="99" width="24" height="1" fill={O} />
        <rect x="15" y="107" width="28" height="24" fill={O} />
        <rect x="18" y="110" width="22" height="18" fill={PINK} />
        <rect x="21" y="114" width="16" height="4" fill={O} />
        <rect x="24" y="113" width="10" height="2" fill={YELLOW} />
        <rect x="26" y="121" width="6" height="4" fill={CREAM} />
        <rect x="27" y="122" width="4" height="1" fill={PINK} />
        <rect x="27" y="131" width="4" height="7" fill="#8a5b4a" />
        <rect x="24" y="137" width="10" height="2" fill={O} />

        {/* hanging star lights under awning */}
        <rect x="66" y="82" width="2" height="4" fill="#e8b779" />
        <rect x="64" y="86" width="6" height="5" fill={YELLOW} />
        <rect x="171" y="82" width="2" height="4" fill="#e8b779" />
        <rect x="169" y="86" width="6" height="5" fill={YELLOW} />
      </svg>
      <span className="scene-sprite scene-cat">
        <PixelSprite sprite={AVATAR_SPRITES.cat} size="100%" />
      </span>
      <span className="scene-sprite scene-pigeon">
        <PixelSprite sprite={MODE_SPRITES.pigeon} size="100%" />
      </span>
      <span className="scene-sprite scene-plane">
        <PixelSprite sprite={MODE_SPRITES.plane} size="100%" />
      </span>
      <span className="scene-sprite scene-car">
        <PixelSprite sprite={MODE_SPRITES.car} size="100%" />
      </span>
    </div>
  )
}
