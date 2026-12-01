import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from "react-native-svg";
import { colors } from "../theme";

const LEAF = colors.primaryLight;
const LEAF_DARK = colors.primary;

function Leaf({
  x,
  y,
  rotate,
  scale = 1,
}: {
  x: number;
  y: number;
  rotate: number;
  scale?: number;
}) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <Path d="M0 0 C6 -18 22 -26 36 -24 C34 -10 22 4 0 0 Z" fill={LEAF} />
      <Path d="M2 -1 C12 -10 22 -16 32 -21" stroke={colors.white} strokeWidth="1.4" fill="none" />
    </G>
  );
}

export function MedicineHero({ width = 240 }: { width?: number }) {
  return (
    <Svg width={width} height={width * 0.62} viewBox="0 0 240 150">
      <Ellipse cx="120" cy="120" rx="115" ry="34" fill={colors.mint} />
      <Leaf x={30} y={128} rotate={-40} scale={1.2} />
      <Leaf x={204} y={118} rotate={-150} scale={1.1} />
      <G>
        <Rect x="60" y="14" width="44" height="14" rx="3" fill={LEAF_DARK} />
        <Rect x="54" y="26" width="56" height="100" rx="12" fill={colors.primary} />
        <Rect x="62" y="56" width="40" height="36" rx="4" fill={colors.white} />
        <Rect x="68" y="64" width="28" height="4" rx="2" fill={colors.mintStrong} />
        <Rect x="68" y="73" width="20" height="4" rx="2" fill={colors.mintStrong} />
      </G>
      <G>
        <Rect x="122" y="40" width="34" height="12" rx="3" fill={LEAF_DARK} />
        <Rect x="116" y="50" width="46" height="76" rx="10" fill={colors.primaryLight} />
        <Rect x="124" y="74" width="30" height="26" rx="4" fill={colors.white} />
        <Path d="M139 80 V94 M132 87 H146" stroke={colors.primary} strokeWidth="4" />
      </G>
      <G>
        <Rect x="142" y="98" width="62" height="34" rx="8" fill="#DDE7EF" />
        {[0, 1, 2, 3].map((i) => (
          <Circle key={`a${i}`} cx={153 + i * 13} cy={109} r="4.5" fill={colors.white} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <Circle key={`b${i}`} cx={153 + i * 13} cy={122} r="4.5" fill={colors.white} />
        ))}
      </G>
    </Svg>
  );
}

export function ShieldLock({ size = 130 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 130 130">
      <Circle cx="65" cy="65" r="56" fill={colors.mint} />
      <Circle cx="14" cy="60" r="3" fill={colors.mintStrong} />
      <Circle cx="118" cy="44" r="3" fill={colors.mintStrong} />
      <Path
        d="M65 18 L102 32 V62 C102 86 86 104 65 112 C44 104 28 86 28 62 V32 Z"
        fill={colors.primary}
      />
      <Path
        d="M65 28 L93 39 V62 C93 81 81 96 65 102 C49 96 37 81 37 62 V39 Z"
        fill="none"
        stroke={colors.white}
        strokeWidth="3"
      />
      <Rect x="51" y="58" width="28" height="22" rx="4" fill={colors.white} />
      <Path
        d="M56 58 V50 C56 44 74 44 74 50 V58"
        stroke={colors.white}
        strokeWidth="4"
        fill="none"
      />
      <Circle cx="65" cy="68" r="3" fill={colors.primary} />
      <Rect x="63.5" y="69" width="3" height="6" rx="1.5" fill={colors.primary} />
    </Svg>
  );
}

export function RxClipboard({ size = 170 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 0.82} viewBox="0 0 170 140">
      <Ellipse cx="85" cy="78" rx="80" ry="56" fill={colors.mint} />
      <Leaf x={22} y={130} rotate={-55} scale={1.1} />
      <Leaf x={34} y={132} rotate={-20} scale={0.8} />
      <Rect x="48" y="16" width="70" height="104" rx="8" fill={colors.primary} />
      <Rect x="55" y="24" width="56" height="90" rx="4" fill={colors.white} />
      <Rect x="70" y="10" width="26" height="14" rx="4" fill={colors.primaryDark} />
      <SvgText x="61" y="54" fontSize="24" fontWeight="bold" fill={colors.primary}>
        Rx
      </SvgText>
      {[66, 78, 90, 102].map((y) => (
        <Rect
          key={y}
          x="61"
          y={y}
          width={y === 102 ? 26 : 42}
          height="4"
          rx="2"
          fill={colors.mintStrong}
        />
      ))}
      <Circle cx="116" cy="104" r="20" fill={colors.primaryLight} />
      <Path
        d="M116 94 V114 M106 104 H126"
        stroke={colors.white}
        strokeWidth="5"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function RxCameraCard({ size = 110 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 110 110">
      <Circle cx="58" cy="54" r="50" fill="rgba(255,255,255,0.12)" />
      <G transform="rotate(12 55 50)">
        <Rect x="28" y="12" width="56" height="74" rx="6" fill={colors.white} />
        <SvgText x="36" y="40" fontSize="20" fontWeight="bold" fill={colors.primary}>
          Rx
        </SvgText>
        {[50, 60, 70].map((y) => (
          <Rect
            key={y}
            x="36"
            y={y}
            width={y === 70 ? 22 : 38}
            height="4"
            rx="2"
            fill={colors.mintStrong}
          />
        ))}
      </G>
      <Circle
        cx="80"
        cy="80"
        r="20"
        fill={colors.primaryDark}
        stroke={colors.white}
        strokeWidth="3"
      />
      <Rect x="70" y="74" width="20" height="14" rx="3" fill={colors.white} />
      <Rect x="76" y="71" width="8" height="4" rx="1" fill={colors.white} />
      <Circle cx="80" cy="81" r="4" fill={colors.primaryDark} />
    </Svg>
  );
}

export function SuccessCheck({ size = 150 }: { size?: number }) {
  const rays = [-60, -25, 25, 60, 120, 155, 205, 240];
  return (
    <Svg width={size} height={size} viewBox="0 0 150 150">
      {rays.map((angle) => (
        <G key={angle} transform={`rotate(${angle} 75 75)`}>
          <Rect x="132" y="72" width="14" height="5" rx="2.5" fill={colors.primaryLight} />
        </G>
      ))}
      <Circle cx="75" cy="75" r="44" fill={colors.primaryLight} />
      <Path
        d="M55 76 L70 91 L97 61"
        stroke={colors.white}
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
