import { expect, test } from 'vitest'
import { editorUrl } from '../src/main/alerts/editor-url'

test.each([
  ['F:\\project\\my app', 'vscode://file/F:/project/my%20app/'],
  ['/Users/me/my-app', 'vscode://file/Users/me/my-app/'],
  ['/Users/me/c#/what?/', 'vscode://file/Users/me/c%23/what%3F/']
])('links to %s', (dir, url) => expect(editorUrl(dir)).toBe(url))
