import React from 'react';

export type RobotState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'success' | 'error';

interface QuantixRobotAvatarProps {
  state: RobotState;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-11 w-11',
  md: 'h-14 w-14',
  lg: 'h-16 w-16',
};

export const QuantixRobotAvatar: React.FC<QuantixRobotAvatarProps> = ({
  state,
  size = 'md',
  className = '',
}) => {
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';
  const isSuccess = state === 'success';
  const isError = state === 'error';

  const accentStroke = isError
    ? '#F87171'
    : isSuccess
    ? '#34D399'
    : '#C5A66A';

  const eyeFill = isError
    ? '#FCA5A5'
    : isSuccess
    ? '#6EE7B7'
    : isListening
    ? '#F3F0E9'
    : '#C5A66A';

  const headTransform = isListening
    ? 'translateY(-1px) rotate(-4deg) scale(1.03)'
    : isError
    ? 'translateX(1px)'
    : isSuccess
    ? 'translateY(-2px) scale(1.03)'
    : 'none';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${SIZE_MAP[size]} ${
        state === 'idle' ? 'q-anim-float' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full overflow-visible"
        style={{
          transform: headTransform,
          transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Acoustic listening/speaking aura rings */}
        {(isListening || isSpeaking) && (
          <circle
            cx="40"
            cy="40"
            r="35"
            stroke={accentStroke}
            strokeWidth="1.4"
            strokeOpacity="0.65"
            className="q-anim-listen-ring"
          />
        )}

        {/* Thinking concentric orbital telemetry ring */}
        {isThinking && (
          <g className="q-anim-orbit">
            <circle
              cx="40"
              cy="40"
              r="34"
              stroke="#C5A66A"
              strokeWidth="1.5"
              strokeDasharray="10 8 4 8"
              strokeOpacity="0.85"
            />
            <circle cx="40" cy="6" r="2.2" fill="#F3F0E9" />
          </g>
        )}

        {/* Precision antenna beacon */}
        <line x1="40" y1="8" x2="40" y2="15" stroke="#D8DEE5" strokeWidth="1.8" strokeLinecap="round" />
        <circle
          cx="40"
          cy="7"
          r="2.8"
          fill={isListening || isSpeaking ? accentStroke : '#263C52'}
          stroke={accentStroke}
          strokeWidth="1.2"
        />

        {/* Side acoustic ear nodes */}
        <rect x="8" y="31" width="5" height="18" rx="2.5" fill="#263C52" stroke={accentStroke} strokeWidth="1.1" />
        <rect x="67" y="31" width="5" height="18" rx="2.5" fill="#263C52" stroke={accentStroke} strokeWidth="1.1" />

        {/* Outer Midnight Sapphire chassis */}
        <rect
          x="13"
          y="15"
          width="54"
          height="50"
          rx="16"
          fill="#101C2C"
          stroke={accentStroke}
          strokeWidth="1.8"
        />

        {/* Inner brushed Deep Blue faceplate */}
        <rect
          x="19"
          y="22"
          width="42"
          height="32"
          rx="10"
          fill="#0B1523"
          stroke="#263C52"
          strokeWidth="1.3"
        />

        {/* Optical eyes */}
        <g className={state === 'idle' || isSpeaking ? 'q-anim-blink' : ''}>
          {isThinking ? (
            <>
              <circle cx="31" cy="35" r="3.4" fill="none" stroke={eyeFill} strokeWidth="1.7" />
              <circle cx="49" cy="35" r="3.4" fill="none" stroke={eyeFill} strokeWidth="1.7" />
              <circle cx="32.2" cy="35" r="1.2" fill="#F3F0E9" />
              <circle cx="50.2" cy="35" r="1.2" fill="#F3F0E9" />
            </>
          ) : isError ? (
            <>
              <line x1="27.5" y1="35" x2="34.5" y2="35" stroke={eyeFill} strokeWidth="2.2" strokeLinecap="round" />
              <line x1="45.5" y1="35" x2="52.5" y2="35" stroke={eyeFill} strokeWidth="2.2" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="31" cy="35" r="3.8" fill={eyeFill} />
              <circle cx="49" cy="35" r="3.8" fill={eyeFill} />
              <circle cx="32" cy="33.8" r="1.1" fill="#101C2C" />
              <circle cx="50" cy="33.8" r="1.1" fill="#101C2C" />
            </>
          )}
        </g>

        {/* Acoustic mouth / waveform display */}
        {isSpeaking ? (
          <g>
            <rect x="29" y="42" width="2.8" height="8" rx="1.4" fill={accentStroke} className="q-anim-wave-1" />
            <rect x="34.2" y="40.5" width="2.8" height="11" rx="1.4" fill="#F3F0E9" className="q-anim-wave-2" />
            <rect x="39.4" y="39.5" width="2.8" height="13" rx="1.4" fill={accentStroke} className="q-anim-wave-3" />
            <rect x="44.6" y="40.5" width="2.8" height="11" rx="1.4" fill="#F3F0E9" className="q-anim-wave-2" />
            <rect x="49.8" y="42" width="2.8" height="8" rx="1.4" fill={accentStroke} className="q-anim-wave-1" />
          </g>
        ) : isListening ? (
          <g>
            <line x1="30" y1="46" x2="50" y2="46" stroke="#C5A66A" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="40" cy="46" r="2.6" fill="#F3F0E9" />
          </g>
        ) : isThinking ? (
          <g>
            <circle cx="33" cy="46" r="1.7" fill="#C5A66A" />
            <circle cx="40" cy="46" r="1.7" fill="#F3F0E9" />
            <circle cx="47" cy="46" r="1.7" fill="#C5A66A" />
          </g>
        ) : isSuccess ? (
          <path
            d="M32 45.5L38 50L49 42.5"
            stroke="#34D399"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : isError ? (
          <path
            d="M33 47.5Q40 44 47 47.5"
            stroke="#F87171"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M33 45.5Q40 48.2 47 45.5"
            stroke="#D8DEE5"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeOpacity="0.85"
          />
        )}

        {/* Subtle Q monogram emblem on chin plate */}
        <text
          x="40"
          y="61.5"
          textAnchor="middle"
          fill="#D8DEE5"
          fillOpacity="0.85"
          fontSize="7"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
        >
          Q
        </text>
      </svg>
    </div>
  );
};
