import React from 'react'

export default function Privacy({language}) {
  const he=language==='he'
  return <small className="privacy" lang={he?'he':'en'} dir={he?'rtl':'ltr'}>
    <a href={he?'./privacy.html#he':'./privacy.html'} target="_blank" rel="noopener noreferrer">
      {he?'מדיניות פרטיות':'Privacy policy'}
    </a>
    {' · '}
    <a href={he?'./privacy.html#terms-he':'./privacy.html#terms'} target="_blank" rel="noopener noreferrer">
      {he?'תנאי שימוש':'Terms of use'}
    </a>
  </small>
}
