/**
 * Pure rendering functions that generate HTML content
 */

const { escapeHtml, wrapWithSpan } = require('../utils/htmlUtils');

// Each side is numbered independently so that numbers match the input text;
// placeholder rows (used purely for alignment) are left unnumbered.
let leftLineCounter = 0;
let rightLineCounter = 0;

const nextLeftLine = () => ++leftLineCounter;
const nextRightLine = () => ++rightLineCounter;

const renderUnchangedLine = (line) => ({
  left: createLineDiv('unchanged', escapeHtml(line), nextLeftLine()),
  right: createLineDiv('unchanged', escapeHtml(line), nextRightLine())
});

const renderLinePair = (wordDiffer) => (oldLine, newLine) => {
  const hasOld = oldLine !== undefined;
  const hasNew = newLine !== undefined;

  if (!hasOld && hasNew) {
    return {
      left: createLineDiv('placeholder', ''),
      right: createLineDiv('added', wrapWithSpan(newLine, 'word-added'), nextRightLine())
    };
  }

  if (hasOld && !hasNew) {
    return {
      left: createLineDiv('removed', wrapWithSpan(oldLine, 'word-removed'), nextLeftLine()),
      right: createLineDiv('placeholder', '')
    };
  }

  if (hasOld && hasNew) {
    const [leftHTML, rightHTML] = wordDiffer(oldLine, newLine);
    return {
      left: createLineDiv('removed', leftHTML, nextLeftLine()),
      right: createLineDiv('added', rightHTML, nextRightLine())
    };
  }

  return { left: '', right: '' };
};

const createLineDiv = (className, content, lineNumber = '') =>
  `<div class="${className}" data-line="${lineNumber}"><span class="line-number">${lineNumber}</span><span class="line-content">${content}</span></div>`;

const resetLineCounter = () => {
  leftLineCounter = 0;
  rightLineCounter = 0;
};


const renderDiffGroup = (wordDiffer, extractLines) => (group) => {
  if (group.unchanged.length > 0) {
    return group.unchanged.flatMap(part =>
      extractLines([part]).map(renderUnchangedLine)
    );
  }

  const removedLines = extractLines(group.removed);
  const addedLines = extractLines(group.added);
  const maxLines = Math.max(removedLines.length, addedLines.length);

  const linePairRenderer = renderLinePair(wordDiffer);

  return Array.from({ length: maxLines }, (_, i) =>
    linePairRenderer(removedLines[i], addedLines[i])
  );
};

const renderAllGroups = (groupedDiff, wordDiffer, extractLines) => {
  resetLineCounter();
  const groupRenderer = renderDiffGroup(wordDiffer, extractLines);
  return groupedDiff.flatMap(groupRenderer);
};

const extractRenderedContent = (renderedLines) => {
  const leftHTML = renderedLines.map(line => line.left).join('');
  const rightHTML = renderedLines.map(line => line.right).join('');

  return { leftHTML, rightHTML };
};

const extractUnifiedContent = (renderedLines) => {
  const unifiedHTML = renderedLines.map(line => {
    // For unified view, prioritize showing actual changes over placeholders
    if (line.left && line.left.includes('placeholder')) {
      return line.right; // Show added line
    } else if (line.right && line.right.includes('placeholder')) {
      return line.left; // Show removed line
    } else {
      // For unchanged lines or modifications, show both removed then added
      const leftHTML = line.left || '';
      const rightHTML = line.right || '';

      if (leftHTML.includes('unchanged')) {
        return leftHTML; // Show unchanged line once
      } else {
        // Show removed line followed by added line
        return leftHTML + rightHTML;
      }
    }
  }).filter(line => line && !line.includes('placeholder')).join('');

  return { leftHTML: unifiedHTML, rightHTML: '' };
};

module.exports = {
  renderUnchangedLine,
  renderLinePair,
  renderDiffGroup,
  renderAllGroups,
  extractRenderedContent,
  extractUnifiedContent,
  createLineDiv,
  resetLineCounter
};
