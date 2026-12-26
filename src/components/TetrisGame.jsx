import React, { useEffect, useRef, useState } from 'react'
import TouchControls from './TouchControls'
import './TetrisGame.css'

function TetrisGame({ hasTouch }) {
  const gameRef = useRef(null)
  const containerRef = useRef(null)
  const helpModalRef = useRef(null)
  const [status, setStatus] = useState({ ready: false, score: 0, lines: 0, combo: 0,
    best: 0, paused: false, gameOver: false, locking: false, audioEnabled: true })
  const [helpOpen, setHelpOpen] = useState(false)
  const [helpMode, setHelpMode] = useState('keyboard')
  const [bootError, setBootError] = useState(false)
  const { audioEnabled } = status
  const scene = () => gameRef.current?.scene?.getScene('TetrisScene')
  const focusBoard = () => containerRef.current?.focus({ preventScroll: true })

  useEffect(() => {
    let game
    let disposed = false
    const receiveState = snapshot => setStatus(current => ({ ...current, ...snapshot }))
    async function startGame() {
      const [{ default: Phaser }, { default: TetrisScene }] = await Promise.all([
        import('phaser'),
        import('../utils/gameClassesFull.js'),
      ])
      if (disposed) return
      game = new Phaser.Game({
        type: Phaser.AUTO, width: 800, height: 900, parent: containerRef.current,
        transparent: true, scene: TetrisScene, antialias: true, audio: { noAudio: true },
        callbacks: {
          preBoot: instance => instance.events.on('tetris-state', receiveState),
          postBoot: instance => {
            instance.canvas.setAttribute('aria-label', '테트리스 게임판')
            instance.canvas.setAttribute('role', 'img')
          }
        }
      })
      gameRef.current = game
    }
    startGame().catch(error => {
      if (disposed) return
      console.error('테트리스 초기화 실패:', error)
      setBootError(true)
    })
    return () => {
      disposed = true
      game?.events.off('tetris-state', receiveState)
      game?.destroy(true)
      gameRef.current = null
    }
  }, [])

  const openHelp = () => {
    const current = scene()
    current?.setPaused(true)
    if (current) current.helpOpen = true
    setHelpMode(window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard')
    setHelpOpen(true)
    helpModalRef.current?.showModal()
  }
  const closeHelp = () => {
    const current = scene()
    if (current) current.helpOpen = false
    setHelpOpen(false)
    focusBoard()
  }
  const runControl = action => {
    const current = scene()
    if (action === 'new') current?.newGame()
    if (action === 'pause') current?.executeAction('pause')
    if (action === 'quit') current?.gameOver()
    focusBoard()
  }

  return (
    <div className="tetris-game-wrapper">
      <div className="tetris-game-container">

        {/* 게임 로고 배너 */}
        <div className="game-logo-bar">
          <a className="play-guide-jump" href="#play-guide" onClick={() => scene()?.setPaused(true)}>게임 안내</a>
          <div className="game-logo-icon" aria-hidden="true">
            <svg viewBox="0 0 52 32" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="0"  y="0" width="15" height="15" rx="3" fill="#00f5ff"/>
              <rect x="0"  y="0" width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
              <rect x="18" y="0" width="15" height="15" rx="3" fill="#00f5ff"/>
              <rect x="18" y="0" width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
              <rect x="36" y="0" width="15" height="15" rx="3" fill="#00f5ff"/>
              <rect x="36" y="0" width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
              <rect x="18" y="17" width="15" height="15" rx="3" fill="#00f5ff"/>
              <rect x="18" y="17" width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
            </svg>
          </div>
          <div className="game-logo-title">
            <h1 className="logo-text-main" aria-label="테트리스 게임">TETRIS<span className="visually-hidden"> 테트리스</span></h1>
            <span className="game-status" role="status" data-nosnippet="">
              {bootError ? '불러오기 실패 · 새로고침해 주세요' : !status.ready ? '불러오는 중…' : status.gameOver ? '게임 종료' : status.paused ? '일시정지' : '플레이 중'}
            </span>
          </div>
          <div className="game-logo-icon logo-icon-right" aria-hidden="true">
            <svg viewBox="0 0 34 52" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="0"  y="0"  width="15" height="15" rx="3" fill="#ff6b9d"/>
              <rect x="0"  y="0"  width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
              <rect x="0"  y="18" width="15" height="15" rx="3" fill="#ff6b9d"/>
              <rect x="0"  y="18" width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
              <rect x="18" y="18" width="15" height="15" rx="3" fill="#ff6b9d"/>
              <rect x="18" y="18" width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
              <rect x="0"  y="36" width="15" height="15" rx="3" fill="#ff6b9d"/>
              <rect x="0"  y="36" width="15" height="5"  rx="3" fill="white" opacity="0.3"/>
            </svg>
          </div>

          {/* 오디오 ON/OFF 토글 버튼 */}
          <button
            id="audio-toggle-btn"
            onClick={event => {
              scene()?.toggleAudio()
              if (event.detail > 0) focusBoard()
            }}
            disabled={!status.ready}
            aria-pressed={audioEnabled}
            className={`audio-toggle-btn${audioEnabled ? '' : ' muted'}`}
            title={audioEnabled ? '오디오 끄기' : '오디오 켜기'}
            aria-label={audioEnabled ? '오디오 끄기' : '오디오 켜기'}
          >
            {audioEnabled ? (
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/>
                <line x1="23" y1="9" x2="17" y2="15" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                <line x1="17" y1="9" x2="23" y2="15" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            )}
          </button>
        </div>

        <div className="game-header">
          <div className="game-hud" data-nosnippet="">
            <div className="hud-panel">
              <div className="hud-label">줄 수</div>
              <div className="hud-value" id="lines-count">{status.lines}</div>
            </div>
            
            <div className="hud-panel">
              <div className="hud-label">점수</div>
              <div className="hud-value" id="current-score">{status.score.toLocaleString()}</div>
            </div>
            
            <div className="hud-panel">
              <div className="hud-label">콤보</div>
              <div className="hud-value" id="combo-count">{status.combo}</div>
            </div>

            <div className="hud-panel hud-panel-best">
              <div className="hud-label">최고 점수</div>
              <div className="hud-value hud-value-best" id="best-score">{status.best.toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div ref={containerRef} id="game-container" tabIndex={0} aria-label="테트리스 게임 조작 영역" />

        {hasTouch && <TouchControls gameRef={gameRef} containerRef={containerRef} disabled={!status.ready || status.paused || status.gameOver || status.locking || helpOpen} />}

        <div className="game-controls">
          <button className="control-btn primary-btn" id="new-game-btn" disabled={!status.ready} onClick={() => runControl('new')}>
            새 게임
          </button>
          <button className="control-btn secondary-btn" id="pause-btn" disabled={!status.ready || status.gameOver} onClick={() => runControl('pause')}>
            {status.paused ? '계속하기' : '일시정지'}
          </button>
          <button className="control-btn secondary-btn" id="help-btn" disabled={!status.ready && !bootError} onClick={openHelp}>
            조작법
          </button>
          <button className="control-btn danger-btn" id="give-up-btn" disabled={!status.ready || status.gameOver} onClick={() => runControl('quit')}>
            게임 포기
          </button>
        </div>
      </div>

      <dialog ref={helpModalRef} id="help-modal" className="help-modal" aria-labelledby="help-title" onClose={closeHelp}>
        <div className="help-modal-content">
          <h2 id="help-title">조작법</h2>
          <div className="help-content">
            <fieldset className="help-inputs">
              <legend className="visually-hidden">입력 방식</legend>
              <label><input type="radio" name="help-mode" checked={helpMode === 'keyboard'} onChange={() => setHelpMode('keyboard')} /> 키보드</label>
              <label><input type="radio" name="help-mode" checked={helpMode === 'touch'} onChange={() => setHelpMode('touch')} /> 터치</label>
            </fieldset>
            <div hidden={helpMode !== 'keyboard'}>
              <p><strong>← →</strong> 이동 · <strong>↑</strong> 회전</p>
              <p><strong>↓</strong> 한 칸씩 내리기 · <strong>Space</strong> 즉시 낙하</p>
              <p><strong>C</strong> 홀드 · <strong>P</strong> 일시정지·계속</p>
            </div>
            <div hidden={helpMode !== 'touch'}>
              <p>탭하면 회전하고, 좌우로 밀면 이동해요.</p>
              <p>위로 밀면 홀드, 아래로 천천히 밀면 한 칸, 빠르게 밀면 즉시 낙하해요.</p>
              <a href="/how-to-play.html#mobile-controls" target="_blank" rel="noopener" aria-label="터치 버튼 그림 (새 탭)">터치 버튼 그림</a>
            </div>
            <nav className="help-links" aria-label="게임 가이드">
              <a href="/how-to-play.html" target="_blank" rel="noopener" aria-label="게임 규칙과 점수표 (새 탭)">게임 규칙·점수표</a>
              <a href="/tetris-tips.html" target="_blank" rel="noopener" aria-label="초보 공략 (새 탭)">초보 공략</a>
            </nav>
          </div>
          <button id="close-help" className="close-help-btn" onClick={() => helpModalRef.current?.close()}>닫기</button>
        </div>
      </dialog>
    </div>
  )
}

export default TetrisGame
