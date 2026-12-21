import * as javascript from './javascript.js';
import * as python from './python.js';
import * as cpp from './cpp.js';
import * as java from './java.js';

const DRIVERS = {
  javascript,
  python,
  cpp,
  java,
};

export const SUPPORTED_LANGUAGES = Object.keys(DRIVERS);

export function getDriver(language) {
  const driver = DRIVERS[language];
  if (!driver) {
    throw new Error(`Unsupported language: ${language}`);
  }
  return driver;
}

export function generateAllStarterCodes({ functionName, params, returnType }) {
  return {
    javascript: javascript.generateStarterCode({ functionName, params, returnType }),
    python: python.generateStarterCode({ functionName, params, returnType }),
    cpp: cpp.generateStarterCode({ functionName, params, returnType }),
    java: java.generateStarterCode({ functionName, params, returnType }),
  };
}
