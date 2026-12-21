const JSDOC_TYPES = {
  int: 'number',
  long: 'number',
  double: 'number',
  string: 'string',
  bool: 'boolean',
  'int[]': 'number[]',
  'string[]': 'string[]',
  'int[][]': 'number[][]',
  'char[]': 'character[]',
};

export const languageId = 93;

export function generateStarterCode({ functionName, params, returnType }) {
  const paramDocs = params
    .map((p) => ` * @param {${JSDOC_TYPES[p.type] || 'any'}} ${p.name}`)
    .join('\n');
  const returnDoc = ` * @return {${JSDOC_TYPES[returnType] || 'any'}}`;
  const paramNames = params.map((p) => p.name).join(', ');

  return `/**
${paramDocs}
${returnDoc}
 */
var ${functionName} = function(${paramNames}) {
    
};
`;
}

export function buildHarness({ userCode, functionName, params }) {
  const argExtractors = params
    .map((p) => `__tc[${JSON.stringify(p.name)}]`)
    .join(', ');

  return `${userCode}

;(function () {
  const __fs = require('fs');
  const __util = require('util');
  const __origWrite = process.stdout.write.bind(process.stdout);
  const __origConsole = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    debug: console.debug,
  };

  const __cases = JSON.parse(__fs.readFileSync(0, 'utf8'));
  const __fn = typeof ${functionName} === 'function' ? ${functionName} : null;

  for (let __i = 0; __i < __cases.length; __i++) {
    const __tc = __cases[__i] || {};
    const __logs = [];
    const __capture = (...args) => __logs.push(__util.format(...args));
    console.log = __capture;
    console.info = __capture;
    console.warn = __capture;
    console.error = __capture;
    console.debug = __capture;

    const __t0 = process.hrtime.bigint();
    let __ok = true;
    let __out = null;
    let __err = '';

    try {
      if (!__fn) {
        throw new Error('Function "${functionName}" is not defined');
      }
      __out = __fn(${argExtractors});
    } catch (e) {
      __ok = false;
      __err = e && e.stack ? String(e.stack).split('\\n')[0] : String(e);
    }

    const __ms = Math.round((Number(process.hrtime.bigint() - __t0) / 1e6) * 100) / 100;
    Object.assign(console, __origConsole);

    const __payload = {
      index: __i,
      ok: __ok,
      output: __out === undefined ? null : __out,
      stdout: __logs.join('\\n'),
      runtimeMs: __ms,
      error: __err,
    };
    __origWrite('__GL_CASE__' + JSON.stringify(__payload) + '\\n');
  }
})();
`;
}
