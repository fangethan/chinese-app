// Tests run in Node, not on a phone: an asset file (a dictionary) is required as its path on disk.
module.exports = { process: (_src, filename) => ({ code: `module.exports = ${JSON.stringify(filename)};` }) };
