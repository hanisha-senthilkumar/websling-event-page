import React from 'react';

export default function SpiderCityBackdrop() {
  return (
    <div className="global-spidercity-bg" aria-hidden="true">
      <picture className="spidercity-picture">
        <source
          media="(orientation: portrait) and (max-width: 900px)"
          srcSet="/images/spidercity-mobile.jpg"
        />
        <img
          src="/images/spidercity-desktop.jpg"
          alt=""
          className="spidercity-bg-img"
          decoding="async"
          fetchPriority="high"
        />
      </picture>
      <div className="global-spidercity-scrim" />
    </div>
  );
}
