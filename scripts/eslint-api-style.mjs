const plugin = {
  rules: {
    'multiline-empty-block': {
      meta: { type: 'layout', fixable: 'whitespace', schema: [], messages: { multiline: '빈 본문도 중괄호를 개행하세요.' } },
      create(context) {
        return {
          'BlockStatement, ClassBody'(node) {
            if (node.body.length || node.loc.start.line !== node.loc.end.line) return;
            context.report({ node, messageId: 'multiline', fix(fixer) {
              const content = context.sourceCode.getText(node).slice(1, -1).trim();
              return fixer.replaceTextRange([node.range[0] + 1, node.range[1] - 1], content ? `\n${content}\n` : '\n');
            } });
          },
        };
      },
    },
  },
};

export default plugin;
