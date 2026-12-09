import { describe, expect, it } from 'vitest'
import { fieldLabel } from './fields'

describe('fieldLabel', () => {
  it('names the fields the server can flag', () => {
    expect(fieldLabel('text.message')).toEqual({ label: '祝福语', tab: 'text' })
    expect(fieldLabel('gallery.photos.1.caption')).toEqual({ label: '第 2 张照片的说明', tab: 'photos' })
    expect(fieldLabel('audio.tracks.0.title')).toEqual({ label: '第 1 首音乐的名字', tab: 'music' })
  })
})
