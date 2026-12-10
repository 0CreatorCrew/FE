// 명찰의 앞면, 뒷면, 끈에 들어갈 그림을 캔버스에 그려 주소로 돌려준다.
// 앞면: 위에 SK AX 로고, 가운데 얼굴, 아래에 이름과 역할. 얼굴 사진은 AI로 만든 것이다(실제 사람이 아니다)
const W = 1024, H = 1440 // 명찰의 비율(1.6 : 2.25)
// 색은 디자인 토큰에서 읽는다(캔버스는 CSS 변수를 모르므로 계산된 값을 꺼낸다)
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const colors = () => ({ ink: token('--text-primary'), sub: token('--text-secondary'), paper: token('--surface-card') })
const font = (size, weight = 700) => `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`
const load = (src) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => resolve(null); image.src = src })
const sheet = (w, h) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; return [canvas, canvas.getContext('2d')] }

// SK AX 로고 그림을 높이 h로 그린다. 가운데 맞춤이면 cx에, 아니면 x에서 시작한다
function brand(ctx, logo, x, y, h, center = false) {
  if (!logo) return
  const w = (logo.width / logo.height) * h
  ctx.drawImage(logo, center ? x - w / 2 : x, y, w, h)
}

export async function badgeImages({ photo, logo: logoSrc, name, label }) {
  await document.fonts?.ready
  const { ink, sub, paper } = colors()
  const [face, logo] = await Promise.all([load(photo), load(logoSrc)])
  const [front, f] = sheet(W, H)
  f.fillStyle = paper; f.fillRect(0, 0, W, H)
  // 얼굴: 흰 바탕 사진이라 카드와 이어진다. 위쪽은 끈 구멍과 상표 자리로 비운다
  if (face) { const w = 900, h = (face.height / face.width) * w; f.drawImage(face, (W - w) / 2, 250, w, h) }
  const fade = f.createLinearGradient(0, 1040, 0, 1190)
  fade.addColorStop(0, 'rgba(255,255,255,0)'); fade.addColorStop(1, paper)
  f.fillStyle = fade; f.fillRect(0, 1040, W, 150)
  f.fillStyle = paper; f.fillRect(0, 1190, W, 250)
  brand(f, logo, 76, 150, 104)
  f.fillStyle = ink; f.font = font(92); f.fillText(name, 84, 1290)
  f.fillStyle = sub; f.font = font(46, 500); f.fillText(label, 84, 1368)

  const [back, b] = sheet(W, H)
  b.fillStyle = paper; b.fillRect(0, 0, W, H)
  brand(b, logo, W / 2, 520, 220, true)
  b.fillStyle = sub; b.font = font(46, 500); b.textAlign = 'center'; b.fillText('수율 분석 AI Agent', W / 2, 800)

  // 끈: 가로로 긴 그림을 끈을 따라 되풀이한다
  const [strap, s] = sheet(640, 160)
  s.fillStyle = paper; s.fillRect(0, 0, 640, 160)
  brand(s, logo, 320, 34, 92, true)
  return { frontImage: front.toDataURL('image/jpeg', 0.92), backImage: back.toDataURL('image/jpeg', 0.92), strapImage: strap.toDataURL('image/png') }
}
