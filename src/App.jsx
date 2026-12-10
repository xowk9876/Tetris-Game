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
      <p>블록을 돌려 가로 한 줄을 빈칸 없이 채우면 그 줄이 사라져요. PC에서는 방향키로 옮기고 위쪽 키로 회전하세요. 휴대폰에서는 게임판을 좌우로 밀어 옮기고 짧게 탭해 회전할 수 있어요.</p>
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

