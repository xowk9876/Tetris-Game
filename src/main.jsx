import React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import App from './App'
import './styles/index.css'

const root = document.getElementById('root')
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)

// 외부 글꼴 응답을 기다리지 않고 서버에서 만든 게임 안내와 화면을 먼저 표시한다.
const fonts = document.getElementById('game-fonts')
if (fonts) fonts.media = 'all'
