import React, { useEffect, useRef } from 'react'
import './Background.css'

function Background() {
  const containerRef = useRef(null)
  const canvasRef = useRef(null)
  const skyRef = useRef(null)

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    const sky = skyRef.current
    if (!container || !canvas || !sky) return

    const ctx = canvas.getContext('2d')
    const skyContext = sky.getContext('2d', { alpha: false })
    if (!ctx || !skyContext) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    canvas.width = Math.max(1, window.innerWidth)
    canvas.height = Math.max(1, window.innerHeight)
    let animationFrame = 0
    let frameCount = 0
    const SKIP_FRAMES = 2

    class Meteor {
      constructor() {
        this.reset()
      }

      reset() {
        this.x = Math.random() * canvas.width
        this.y = -50
        this.speedX = (Math.random() - 0.5) * 2
        this.speedY = Math.random() * 3 + 2
        this.length = Math.random() * 80 + 40
        this.life = 1
        this.color = [
          [0, 245, 255],
          [255, 107, 157],
          [255, 215, 0]
        ][Math.floor(Math.random() * 3)]
      }

      update() {
        this.x += this.speedX
        this.y += this.speedY
        this.life -= 0.01

        if (this.y > canvas.height + 50 || this.life <= 0) {
          this.reset()
        }
      }

      draw() {
        ctx.save()
        ctx.globalAlpha = this.life

        const gradient = ctx.createLinearGradient(
          this.x, this.y,
          this.x - this.speedX * this.length, this.y - this.speedY * this.length
        )
        gradient.addColorStop(0, `rgba(${this.color[0]}, ${this.color[1]}, ${this.color[2]}, 1)`)
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')

        ctx.strokeStyle = gradient
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(this.x, this.y)
        ctx.lineTo(this.x - this.speedX * this.length, this.y - this.speedY * this.length)
        ctx.stroke()

        ctx.restore()
      }
    }

    class BlockParticle {
      constructor() {
        this.reset()
      }

      reset() {
        this.x = Math.random() * canvas.width
        this.y = -30
        this.size = Math.random() * 12 + 8
        this.speedY = Math.random() * 1.5 + 0.5
        this.rotation = Math.random() * Math.PI * 2
        this.rotationSpeed = (Math.random() - 0.5) * 0.05
        this.color = [
          [0, 245, 255],
          [255, 107, 157],
          [255, 215, 0],
          [76, 175, 80]
        ][Math.floor(Math.random() * 4)]
        this.opacity = 0.5
      }

      update() {
        this.y += this.speedY
        this.rotation += this.rotationSpeed
        this.opacity -= 0.003

        if (this.y > canvas.height + 50 || this.opacity <= 0) {
          this.reset()
        }
      }

      draw() {
        ctx.save()
        ctx.globalAlpha = this.opacity
        ctx.translate(this.x, this.y)
        ctx.rotate(this.rotation)

        ctx.fillStyle = `rgba(${this.color[0]}, ${this.color[1]}, ${this.color[2]}, 0.8)`
        ctx.fillRect(-this.size/2, -this.size/2, this.size, this.size)

        ctx.strokeStyle = `rgba(255, 255, 255, 0.5)`
        ctx.lineWidth = 1
        ctx.strokeRect(-this.size/2, -this.size/2, this.size, this.size)

        ctx.restore()
      }
    }

    const stars = Array.from({ length: 150 }, () => ({
      x: Math.random(), y: Math.random(), size: Math.random() * 1.5 + 0.5, alpha: Math.random() * 0.3 + 0.5,
    }))
    const nebulaColors = ['0, 245, 255', '255, 107, 157', '138, 43, 226']
    const nebulae = Array.from({ length: 3 }, () => ({
      x: Math.random(), y: Math.random(), radius: Math.random() * 200 + 100,
      color: nebulaColors[Math.floor(Math.random() * nebulaColors.length)],
    }))
    const meteors = Array.from({ length: 3 }, () => new Meteor())
    const blockParticles = Array.from({ length: 15 }, () => new BlockParticle())

    function drawSky() {
      sky.width = canvas.width
      sky.height = canvas.height
      const gradient = skyContext.createLinearGradient(0, 0, sky.width, sky.height)
      gradient.addColorStop(0, '#000011')
      gradient.addColorStop(0.5, '#0f0f23')
      gradient.addColorStop(1, '#000011')
      skyContext.fillStyle = gradient
      skyContext.fillRect(0, 0, sky.width, sky.height)

      for (const nebula of nebulae) {
        const x = nebula.x * sky.width
        const y = nebula.y * sky.height
        const glow = skyContext.createRadialGradient(x, y, 0, x, y, nebula.radius)
        glow.addColorStop(0, `rgba(${nebula.color}, 0.15)`)
        glow.addColorStop(1, 'transparent')
        skyContext.fillStyle = glow
        skyContext.fillRect(x - nebula.radius, y - nebula.radius, 2 * nebula.radius, 2 * nebula.radius)
      }
      for (const star of stars) {
        skyContext.beginPath()
        skyContext.arc(star.x * sky.width, star.y * sky.height, star.size, 0, Math.PI * 2)
        skyContext.fillStyle = `rgba(255, 255, 255, ${star.alpha})`
        skyContext.fill()
      }
    }

    let time = 0

    const animate = () => {
      if (document.hidden) return
      frameCount++

      // 프레임 스킵: 매 3프레임마다 한 번씩만 업데이트
      const shouldUpdate = motion.matches || frameCount % (SKIP_FRAMES + 1) === 0

      if (shouldUpdate) {
        time += 0.02

        ctx.clearRect(0, 0, canvas.width, canvas.height)
        meteors.forEach(meteor => {
          meteor.update()
          meteor.draw()
        })

        // 블록 파티클 그리기
        blockParticles.forEach(block => {
          block.update()
          block.draw()
        })

        // CSS 변수 업데이트 (느리게)
        container.style.setProperty('--grid-offset-x', `${Math.sin(time) * 15}px`)
        container.style.setProperty('--grid-offset-y', `${Math.cos(time * 0.5) * 15}px`)
      }

      if (!motion.matches) animationFrame = requestAnimationFrame(animate)
    }

    const handleResize = () => {
      const newWidth = Math.max(1, window.innerWidth)
      const newHeight = Math.max(1, window.innerHeight)
      const widthRatio = newWidth / canvas.width
      const heightRatio = newHeight / canvas.height

      canvas.width = newWidth
      canvas.height = newHeight

      drawSky()
      blockParticles.forEach(block => {
        block.x *= widthRatio
        block.y *= heightRatio
      })
    }

    const restart = () => {
      cancelAnimationFrame(animationFrame)
      frameCount = SKIP_FRAMES
      animate()
    }
    const resize = () => { handleResize(); restart() }
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', restart)
    motion.addEventListener('change', restart)
    drawSky()
    restart()

    return () => {
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', restart)
      motion.removeEventListener('change', restart)
      cancelAnimationFrame(animationFrame)
    }
  }, [])

  return (
    <div ref={containerRef} className="background-container" aria-hidden="true">
      <canvas ref={skyRef} className="background-canvas" />
      <canvas ref={canvasRef} className="background-canvas" />
      <div className="background-3d-grid" />
      <div className="background-gradient-overlay" />
    </div>
  )
}

export default Background

