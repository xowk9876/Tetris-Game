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
    <>
    <div className="app" id="play">
      {hasTouch === false && <Background />}
      <TetrisGame hasTouch={hasTouch === true} />
    </div>
    <section className="play-guide" id="play-guide" aria-labelledby="play-guide-title" tabIndex={-1}>
      <h2 id="play-guide-title">테트리스 게임하기: 첫 줄 지우기</h2>
      <p>가로 한 줄을 채우면 그 줄이 사라져요. PC에서는 ← →로 이동하고 ↑로 회전해요. 휴대폰에서는 게임판을 좌우로 밀어 이동하고 탭해 회전해요.</p>
      <nav aria-label="테트리스 플레이 가이드">
        <a href="/how-to-play.html">키보드·모바일 조작법과 점수표</a>
        <a href="/tetris-tips.html">홀드로 긴 막대를 남겨 네 줄 지우는 법</a>
      </nav>
      <a href="#play">게임 화면으로 돌아가기 ↑</a>
    </section>
    </>
  )
}

export default App

