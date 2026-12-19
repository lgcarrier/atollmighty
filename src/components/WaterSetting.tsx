import type { WaterState } from '../game/rendering/water';

interface WaterSettingProps {
  state: WaterState;
  onChange: (enabled: boolean) => void;
}

function description({ status, backend }: WaterState) {
  if (status === 'loading') return 'Activation des reflets…';
  if (status === 'fallback') return 'Mode de secours · Canvas 2D';
  if (backend === 'webgl2') return 'Eau et reflets · WebGL 2';
  if (backend === 'webgpu') return 'Eau et reflets · WebGPU';
  return 'Eau classique · Canvas 2D';
}

export function WaterSetting({ state, onChange }: WaterSettingProps) {
  const enabled = state.requested !== 'canvas';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-labelledby="water-label"
      aria-describedby="water-status"
      onClick={() => onChange(!enabled)}
      className="water-setting tiki-panel pointer-events-auto flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[#fff8eb] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
    >
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <circle cx="18" cy="18" r="17" fill="#18334b" stroke="#190e06" strokeWidth="2" />
        <path d="M10 18a8 8 0 1 1 16 0" fill="#ffc44b" />
        <path
          d="M18 4v2M7 9l2 2M29 9l-2 2"
          stroke="#ffe796"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path d="M3 18Q11 15 18 18T33 18Q31 33 18 33T3 18" fill="#057f99" />
        <path
          d="M4 18Q11 15 18 18T32 18M8 24q5-2 10 0t10 0"
          stroke="#91fbf5"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M16 21h5M17 27h3" stroke="#fff6bc" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="flex-1">
        <span id="water-label" className="font-display block text-base leading-5 font-bold">
          Graphismes améliorés
        </span>
        <span
          id="water-status"
          role="status"
          className="block text-xs leading-5 font-bold text-[#f3d9b1]"
        >
          {description(state)}
        </span>
      </span>
      <span aria-hidden="true" className="water-track" />
    </button>
  );
}
