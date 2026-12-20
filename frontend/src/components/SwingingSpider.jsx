import React from 'react';

export default function SwingingSpider({
  className = '',
  duration = '5.2s',
  delay = '0s',
  baseLength = 76,
  stretch = 42,
  size = 44,
  variant = 'dark',
}) {
  const style = {
    '--spider-duration': duration,
    '--spider-delay': delay,
    '--thread-base': `${baseLength}px`,
    '--thread-stretch': `${stretch}px`,
  };

  const imgSrc =
    variant === 'red'
      ? '/cursors/spider-emblem-red.svg'
      : '/cursors/spider-emblem-dark.svg';

  return (
    <div className={`swinging-spider ${className}`.trim()} style={style} aria-hidden="true">
      <div className="spider-rig">
        <div className={`spider-thread${variant === 'red' ? ' spider-thread-glow' : ''}`} />
        <img
          src={imgSrc}
          alt=""
          width={size}
          height={size}
          className={`spider-svg spider-emblem-img${variant === 'red' ? ' spider-svg-glow' : ''}`}
        />
      </div>
    </div>
  );
}
