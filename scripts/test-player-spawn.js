// Real-game tests use the same private caches and network path as the launcher.
const path = require('node:path');
const {run} = require('../tools/start-two-games');
const options = process.argv.includes('--pair') ? {} : {documentsRoots: [path.resolve(__dirname, '../artifacts/second-game/Documents')]};
run(options).catch(error => {console.error(error.stack); process.exitCode = 1;});
