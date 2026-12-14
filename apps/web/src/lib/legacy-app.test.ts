import { describe, expect, test } from 'bun:test'
import { clearLegacyStorage, legacyRedirectPath } from '@/lib/legacy-app'

class MemoryStorage implements Storage {
  private items = new Map<string, string>()
  get length() { return this.items.size }
  clear() { this.items.clear() }
  getItem(key: string) { return this.items.get(key) ?? null }
  key(index: number) { return [...this.items.keys()][index] ?? null }
  removeItem(key: string) { this.items.delete(key) }
  setItem(key: string, value: string) { this.items.set(key, value) }
}

describe('legacyRedirectPath', () => {
  test('maps old app paths to new pages', () => {
    expect(legacyRedirectPath('/user')).toBe('/account')
    expect(legacyRedirectPath('/settings')).toBe('/account')
    expect(legacyRedirectPath('/support/')).toBe('/account')
    expect(legacyRedirectPath('/sign-in')).toBe('/login')
    expect(legacyRedirectPath('/new')).toBe('/product')
    expect(legacyRedirectPath('/products')).toBe('/product')
    expect(legacyRedirectPath('/users')).toBe('/product')
    expect(legacyRedirectPath('/list/2025-01-01')).toBe('/orders')
    expect(legacyRedirectPath('/64b7f0c2a1d3e4f5a6b7c8d9')).toBe('/orders')
  })

  test('leaves new app paths alone', () => {
    for (const path of ['/', '/product', '/product/new', '/orders', '/orders/12', '/account', '/login', '/cart', '/plans']) {
      expect(legacyRedirectPath(path)).toBeNull()
    }
  })
})

describe('clearLegacyStorage', () => {
  test('removes old keys and keeps this app keys', () => {
    const storage = new MemoryStorage()
    storage.setItem('user.id', '"abc"')
    storage.setItem('products', '[]')
    storage.setItem('persianpart_token', 't')
    storage.setItem('persianpart_text_v1:1:note', '"x"')

    clearLegacyStorage(storage)

    expect(storage.getItem('user.id')).toBeNull()
    expect(storage.getItem('products')).toBeNull()
    expect(storage.getItem('persianpart_token')).toBe('t')
    expect(storage.getItem('persianpart_text_v1:1:note')).toBe('"x"')
  })

  test('runs only once', () => {
    const storage = new MemoryStorage()
    clearLegacyStorage(storage)
    storage.setItem('later-key', '1')

    clearLegacyStorage(storage)

    expect(storage.getItem('later-key')).toBe('1')
  })
})
