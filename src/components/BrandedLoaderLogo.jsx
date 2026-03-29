import React, { useState, useEffect } from 'react';
import { DEFAULT_LOGO_SRC } from '../lib/branding.js';

export default function BrandedLoaderLogo({ src, size = 80, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const effective = failed ? DEFAULT_LOGO_SRC : src;
  return (
    <img
      src={effective}
      alt=""
      width={size}
      height={size}
      className={className}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
