import { describe, it, expect, beforeEach } from 'vitest'
import { JSDOM } from 'jsdom'

// Set up DOM for tests
const dom = new JSDOM()
global.document = dom.window.document
global.window = dom.window

const {
  renderUnchangedLine,
  renderLinePair,
  renderDiffGroup,
  renderAllGroups,
  extractRenderedContent,
  extractUnifiedContent,
  createLineDiv,
  resetLineCounter
} = require('../../src/render/renderer')

describe('Renderer', () => {
  beforeEach(() => {
    resetLineCounter()
  })

  describe('createLineDiv', () => {
    it('should create line div with class, content and line number', () => {
      const result = createLineDiv('test-class', 'content', 1)
      expect(result).toBe('<div class="test-class" data-line="1"><span class="line-number">1</span><span class="line-content">content</span></div>')
    })

    it('should handle empty content', () => {
      const result = createLineDiv('empty', '', 1)
      expect(result).toBe('<div class="empty" data-line="1"><span class="line-number">1</span><span class="line-content"></span></div>')
    })

    it('should leave the line number blank when none is given', () => {
      const result = createLineDiv('placeholder', '')
      expect(result).toBe('<div class="placeholder" data-line=""><span class="line-number"></span><span class="line-content"></span></div>')
    })
  })

  describe('renderUnchangedLine', () => {
    it('should render unchanged line for both sides', () => {
      const result = renderUnchangedLine('Hello world')

      expect(result.left).toBe('<div class="unchanged" data-line="1"><span class="line-number">1</span><span class="line-content">Hello world</span></div>')
      expect(result.right).toBe('<div class="unchanged" data-line="1"><span class="line-number">1</span><span class="line-content">Hello world</span></div>')
    })

    it('should escape HTML in unchanged line', () => {
      const result = renderUnchangedLine('<script>alert("test")</script>')

      expect(result.left).toContain('&lt;script&gt;')
      expect(result.right).toContain('&lt;script&gt;')
    })
  })

  describe('renderLinePair', () => {
    const mockWordDiffer = (oldLine, newLine) => {
      if (oldLine === 'old' && newLine === 'new') {
        return ['<span class="word-removed">old</span>', '<span class="word-added">new</span>']
      }
      return [oldLine, newLine]
    }

    const linePairRenderer = renderLinePair(mockWordDiffer)

    it('should handle addition only', () => {
      const result = linePairRenderer(undefined, 'new line')

      expect(result.left).toBe('<div class="placeholder" data-line=""><span class="line-number"></span><span class="line-content"></span></div>')
      expect(result.right).toBe('<div class="added" data-line="1"><span class="line-number">1</span><span class="line-content"><span class="word-added">new line</span></span></div>')
    })

    it('should handle removal only', () => {
      const result = linePairRenderer('old line', undefined)

      expect(result.left).toBe('<div class="removed" data-line="1"><span class="line-number">1</span><span class="line-content"><span class="word-removed">old line</span></span></div>')
      expect(result.right).toBe('<div class="placeholder" data-line=""><span class="line-number"></span><span class="line-content"></span></div>')
    })

    it('should handle modification with word diff', () => {
      const result = linePairRenderer('old', 'new')

      expect(result.left).toBe('<div class="removed" data-line="1"><span class="line-number">1</span><span class="line-content"><span class="word-removed">old</span></span></div>')
      expect(result.right).toBe('<div class="added" data-line="1"><span class="line-number">1</span><span class="line-content"><span class="word-added">new</span></span></div>')
    })

    it('should handle absent inputs', () => {
      const result = linePairRenderer(undefined, undefined)

      expect(result.left).toBe('')
      expect(result.right).toBe('')
    })

    it('should treat an empty string as a genuine blank line, not an absent one', () => {
      const result = linePairRenderer('', undefined)

      expect(result.left).toContain('class="removed"')
      expect(result.left).toContain('data-line="1"')
      expect(result.right).toContain('class="placeholder"')
    })
  })

  describe('renderDiffGroup', () => {
    const mockWordDiffer = (oldLine, newLine) => [oldLine, newLine]
    const mockExtractLines = (parts) => parts.flatMap(part => part.value.split('\n').filter(line => line))

    const groupRenderer = renderDiffGroup(mockWordDiffer, mockExtractLines)

    it('should render unchanged group', () => {
      const group = {
        unchanged: [{ value: 'Line 1\nLine 2\n' }],
        removed: [],
        added: []
      }

      const result = groupRenderer(group)

      expect(result).toHaveLength(2)
      expect(result[0].left).toContain('unchanged')
      expect(result[0].right).toContain('unchanged')
    })

    it('should render changed group', () => {
      const group = {
        unchanged: [],
        removed: [{ value: 'old line\n' }],
        added: [{ value: 'new line\n' }]
      }

      const result = groupRenderer(group)

      expect(result).toHaveLength(1)
      expect(result[0].left).toContain('removed')
      expect(result[0].right).toContain('added')
    })

    it('should handle uneven line counts', () => {
      const group = {
        unchanged: [],
        removed: [{ value: 'old1\nold2\n' }],
        added: [{ value: 'new1\n' }]
      }

      const result = groupRenderer(group)

      expect(result).toHaveLength(2) // Max of removed (2) and added (1)
    })
  })

  describe('renderAllGroups', () => {
    const mockWordDiffer = (oldLine, newLine) => [oldLine, newLine]
    const mockExtractLines = (parts) => parts.flatMap(part => part.value.split('\n').filter(line => line))

    it('should render all groups in sequence', () => {
      const groupedDiff = [
        {
          unchanged: [{ value: 'unchanged\n' }],
          removed: [],
          added: []
        },
        {
          unchanged: [],
          removed: [{ value: 'old\n' }],
          added: [{ value: 'new\n' }]
        }
      ]

      const result = renderAllGroups(groupedDiff, mockWordDiffer, mockExtractLines)

      expect(result).toHaveLength(2)
      expect(result[0].left).toContain('unchanged')
      expect(result[1].left).toContain('removed')
    })
  })

  describe('extractRenderedContent', () => {
    it('should extract left and right HTML content', () => {
      const renderedLines = [
        { left: '<div>left1</div>', right: '<div>right1</div>' },
        { left: '<div>left2</div>', right: '<div>right2</div>' }
      ]

      const result = extractRenderedContent(renderedLines)

      expect(result.leftHTML).toBe('<div>left1</div><div>left2</div>')
      expect(result.rightHTML).toBe('<div>right1</div><div>right2</div>')
    })

    it('should handle empty rendered lines', () => {
      const result = extractRenderedContent([])

      expect(result.leftHTML).toBe('')
      expect(result.rightHTML).toBe('')
    })
  })

  describe('extractUnifiedContent', () => {
    it('should extract unified content prioritizing added lines over placeholders', () => {
      const renderedLines = [
        { left: '<div class="placeholder">placeholder</div>', right: '<div class="added">added line</div>' }
      ]

      const result = extractUnifiedContent(renderedLines)

      expect(result.leftHTML).toContain('added line')
      expect(result.rightHTML).toBe('')
    })

    it('should extract unified content prioritizing removed lines over placeholders', () => {
      const renderedLines = [
        { left: '<div class="removed">removed line</div>', right: '<div class="placeholder">placeholder</div>' }
      ]

      const result = extractUnifiedContent(renderedLines)

      expect(result.leftHTML).toContain('removed line')
      expect(result.rightHTML).toBe('')
    })

    it('should show unchanged lines once in unified view', () => {
      const renderedLines = [
        { left: '<div class="unchanged">same line</div>', right: '<div class="unchanged">same line</div>' }
      ]

      const result = extractUnifiedContent(renderedLines)

      expect(result.leftHTML).toContain('same line')
      expect(result.rightHTML).toBe('')
    })

    it('should combine removed and added lines for modifications', () => {
      const renderedLines = [
        { left: '<div class="removed">old line</div>', right: '<div class="added">new line</div>' }
      ]

      const result = extractUnifiedContent(renderedLines)

      expect(result.leftHTML).toContain('old line')
      expect(result.leftHTML).toContain('new line')
      expect(result.rightHTML).toBe('')
    })

    it('should handle empty rendered lines', () => {
      const result = extractUnifiedContent([])

      expect(result.leftHTML).toBe('')
      expect(result.rightHTML).toBe('')
    })

    it('should filter out placeholder content', () => {
      const renderedLines = [
        { left: '<div class="placeholder">placeholder</div>', right: '<div class="placeholder">placeholder</div>' }
      ]

      const result = extractUnifiedContent(renderedLines)

      expect(result.leftHTML).toBe('')
      expect(result.rightHTML).toBe('')
    })
  })

  describe('Line Counter', () => {
    it('should increment line counter for each rendered line', () => {
      const line1 = renderUnchangedLine('content1')
      const line2 = renderUnchangedLine('content2')
      const line3 = renderUnchangedLine('content3')

      expect(line1.left).toContain('data-line="1"')
      expect(line2.left).toContain('data-line="2"')
      expect(line3.left).toContain('data-line="3"')
    })

    it('should reset line counter when resetLineCounter is called', () => {
      renderUnchangedLine('content1')
      renderUnchangedLine('content2')

      resetLineCounter()
      const line1 = renderUnchangedLine('content')

      expect(line1.left).toContain('data-line="1"')
      expect(line1.right).toContain('data-line="1"')
    })

    it('should reset line counter in renderAllGroups', () => {
      renderUnchangedLine('content1')
      renderUnchangedLine('content2')

      const mockWordDiffer = (oldLine, newLine) => [oldLine, newLine]
      const mockExtractLines = (parts) => parts.map(part => part.value.split('\n').filter(line => line))

      const groupedDiff = [
        {
          unchanged: [{ value: 'unchanged line\n' }],
          removed: [],
          added: []
        }
      ]

      const result = renderAllGroups(groupedDiff, mockWordDiffer, mockExtractLines)

      // Should have reset counter and started from 1 again
      expect(result[0].left).toContain('data-line="1"')
      expect(result[0].right).toContain('data-line="1"')
    })
  })

  describe('Line Number Structure', () => {
    beforeEach(() => {
      resetLineCounter()
    })

    it('should include line-number and line-content spans in every line', () => {
      const result = createLineDiv('test-class', 'test content', 1)

      expect(result).toContain('<span class="line-number">1</span>')
      expect(result).toContain('<span class="line-content">test content</span>')
    })

    it('should have correct line number sequence in unchanged lines', () => {
      const result1 = renderUnchangedLine('first line')
      const result2 = renderUnchangedLine('second line')

      expect(result1.left).toContain('<span class="line-number">1</span>')
      expect(result1.right).toContain('<span class="line-number">1</span>')
      expect(result2.left).toContain('<span class="line-number">2</span>')
      expect(result2.right).toContain('<span class="line-number">2</span>')
    })

    it('should maintain line number sequence in mixed diff types', () => {
      const mockWordDiffer = (oldLine, newLine) => [oldLine, newLine]
      const linePairRenderer = renderLinePair(mockWordDiffer)

      // First render an unchanged line
      const unchanged = renderUnchangedLine('same line')
      expect(unchanged.left).toContain('<span class="line-number">1</span>')
      expect(unchanged.right).toContain('<span class="line-number">1</span>')

      // Then render a changed line pair
      const changed = linePairRenderer('old line', 'new line')
      expect(changed.left).toContain('<span class="line-number">2</span>')
      expect(changed.right).toContain('<span class="line-number">2</span>')
    })

    it('should give placeholders an empty line number span', () => {
      const result = createLineDiv('placeholder', '')

      expect(result).toContain('<span class="line-number"></span>')
      expect(result).toContain('<span class="line-content"></span>')
    })

    it('should number each side independently, skipping placeholders', () => {
      const mockWordDiffer = (oldLine, newLine) => [oldLine, newLine]
      const mockExtractLines = (parts) => parts.flatMap(part => part.value.split('\n').filter(line => line))

      // Original: a, x, b   Modified: a, b, y
      const groupedDiff = [
        { unchanged: [{ value: 'a\n' }], removed: [], added: [] },
        { unchanged: [], removed: [{ value: 'x\n' }], added: [] },
        { unchanged: [{ value: 'b\n' }], removed: [], added: [] },
        { unchanged: [], removed: [], added: [{ value: 'y\n' }] }
      ]

      const result = renderAllGroups(groupedDiff, mockWordDiffer, mockExtractLines)
      const numbers = (html) => html.match(/data-line="(\d*)"/)[1]

      expect(result.map(row => numbers(row.left))).toEqual(['1', '2', '3', ''])
      expect(result.map(row => numbers(row.right))).toEqual(['1', '', '2', '3'])
    })

    it('should wrap word-diffed content inside line-content span', () => {
      const mockWordDiffer = (oldLine, newLine) => {
        return ['<span class="word-removed">old</span>', '<span class="word-added">new</span>']
      }
      const linePairRenderer = renderLinePair(mockWordDiffer)

      const result = linePairRenderer('old word', 'new word')

      expect(result.left).toContain('<span class="line-number">1</span>')
      expect(result.right).toContain('<span class="line-number">1</span>')
      expect(result.left).toContain('<span class="line-content"><span class="word-removed">old</span></span>')
      expect(result.right).toContain('<span class="line-content"><span class="word-added">new</span></span>')
    })
  })
})
