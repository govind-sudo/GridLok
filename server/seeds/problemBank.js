export async function loadProblems(batchNumber = null) {
  const batches = batchNumber ? [batchNumber] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const all = [];

  for (const num of batches) {
    const padded = String(num).padStart(2, '0');
    try {
      const mod = await import(`./batches/batch${padded}.js`);
      if (Array.isArray(mod.default)) {
        all.push(...mod.default);
      }
    } catch (err) {
      if (err.code === 'ERR_MODULE_NOT_FOUND' && !batchNumber) {
        continue;
      }
      throw err;
    }
  }

  return all;
}
