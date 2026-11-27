import React, { useEffect, useState } from 'react'
import TetrisGame from './components/TetrisGame'
import Background from './components/Background'
import './styles/App.css'

function App() {
  const [hasTouch, setHasTouch] = useState(null)
  useEffect(() => {
    const media = window.matchMedia('(any-pointer: coarse)')
    const update = () => setHasTouch(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  return (
    <div className="app">
      {hasTouch === false && <Background />}
      <TetrisGame hasTouch={hasTouch === true} />
    </div>
  )
}

export default App

