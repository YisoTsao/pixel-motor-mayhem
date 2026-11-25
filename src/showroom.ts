import * as T from 'three'
import { box, batch, mesh } from './scenery'

export function showroom(scene: T.Scene) {
  const stage = new T.Group()
  stage.position.set(240, 0, 180)
  scene.add(stage)
  box(stage, '#e4ccb0', 0, -0.14, 0, 22, 0.25, 16)
  for (let x = -5; x <= 5; x++)
    for (let z = -3; z <= 3; z++) {
      if ((x + z) % 2 === 0) box(stage, '#a9b5a7', x * 2, -0.009, z * 2, 2, 0.02, 2)
    }
  const back = -5.8
  for (const x of [-11, 11]) {
    box(stage, '#c3b390', x, 3.2, 0.1, 0.22, 6.4, 12)
    box(stage, '#5d938a', x * 0.986, 1.18, 0.1, 0.12, 2.36, 12)
    for (let i = 0; i < 4; i++)
      box(stage, '#8ab7b7', x * 0.983, 3.6, -4.5 + i * 2.3, 0.1, 1.65, 2.1)
  }

  box(stage, '#ddccaf', 0, 3.2, back, 22, 6.4, 0.3)
  box(stage, '#4f908c', 0, 1.1, back + 0.2, 22, 2.2, 0.1)
  box(stage, '#a43f35', 0, 2.26, back + 0.22, 22, 0.18, 0.16)
  for (let j = 0; j < 2; j++)
    for (let i = -8; i <= 8; i++)
      box(
        stage,
        (i + j) % 2 ? '#354454' : '#e7d9bb',
        i * 0.54,
        4.98 + j * 0.54,
        back + 0.2,
        0.54,
        0.54,
        0.1,
      )
  // A roll-up workshop door, steel tracks and workbench tool board.
  box(stage, '#263447', -5.4, 2.08, back + 0.25, 5.8, 4.16, 0.18)
  for (let i = 0; i < 14; i++)
    box(stage, i % 2 ? '#8ba8a5' : '#759a98', -5.4, 0.17 + i * 0.29, back + 0.4, 5.35, 0.26, 0.15)
  box(stage, '#976948', 3, 2.94, back + 0.3, 5, 1.45, 0.18)
  for (let i = 0; i < 9; i++) {
    const tool = box(
      stage,
      i % 3 ? '#566474' : '#e8b84d',
      1.15 + i * 0.46,
      2.86 + (i % 2) * 0.17,
      back + 0.42,
      0.11,
      0.63,
      0.13,
    )
    tool.rotation.z = ((i % 3) - 1) * 0.29
  }
  box(stage, '#9b493e', 3, 0.85, back + 0.8, 5.2, 1.7, 1)
  box(stage, '#e5bea1', 3, 1.77, back + 0.8, 5.45, 0.18, 1.2)
  for (let i = 0; i < 3; i++)
    box(stage, '#c2957b', 3, 0.48 + i * 0.38, back + 1.36, 4.85, 0.08, 0.1)
  for (const x of [-8.3, 7.4]) {
    box(stage, '#b9473e', x, 3, back + 0.32, 0.28, 6, 0.3)
    box(stage, '#edcc87', x, 4.3, back + 0.55, 1.2, 0.36, 0.36)
  }
  for (let i = 0; i < 3; i++)
    mesh(
      stage,
      new T.TorusGeometry(0.53, 0.19, 8, 18),
      '#37414b',
      6.4,
      0.24 + i * 0.34,
      back + 1.4,
    ).rotation.x = Math.PI / 2
  const disc = mesh(stage, new T.CylinderGeometry(3.36, 3.45, 0.2, 64), '#3a5260', 0, 0.1, 0.35)
  mesh(stage, new T.CylinderGeometry(3.27, 3.34, 0.11, 64), '#e8c388', 0, 0.25, 0.35)
  mesh(stage, new T.CylinderGeometry(3.16, 3.23, 0.08, 64), '#638985', 0, 0.335, 0.35)
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    box(
      stage,
      i % 3 ? '#d0c298' : '#b65343',
      3.16 * Math.sin(a),
      0.382,
      0.35 + 3.16 * Math.cos(a),
      0.18,
      0.025,
      0.22,
    ).rotation.y = a
  }
  disc.name = 'Turntable'
  batch(stage)
  return stage
}
