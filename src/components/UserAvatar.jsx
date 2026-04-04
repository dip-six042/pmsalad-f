// ============================================================================
// UserAvatar — Universal avatar component
// Shows profile picture if uploaded, otherwise initials fallback.
// Reads from AppContext avatarMap so all instances update simultaneously.
// ============================================================================
import React from 'react';
import { useApp } from '../context/AppContext';

export default function UserAvatar({ userId, name, size = 24, className = '' }) {
  const { avatarMap } = useApp();
  const photoUrl = userId ? avatarMap?.[userId] : null;

  const initials = (name || '?')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const style = {
    width: size,
    height: size,
    borderRadius: '50%',
    flexShrink: 0,
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };

  if (photoUrl) {
    return (
      <div style={style} className={className} title={name}>
        <img src={photoUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
    );
  }

  return (
    <div
      style={{
        ...style,
        background: 'rgba(108,92,231,0.18)',
        color: '#6C5CE7',
        fontSize: size * 0.38,
        fontWeight: 700,
      }}
      className={className}
      title={name}
    >
      {initials}
    </div>
  );
}
