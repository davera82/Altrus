const { execSync } = require('child_process');
const port = process.argv[2] || '8099';
const net = require('net');

function checkPort(p) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(parseInt(p), () => {
      server.close();
      resolve(true);
    }).on('error', () => {
      resolve(false);
    });
  });
}

async function main() {
  const isFree = await checkPort(port);
  if (isFree) {
    console.log(`Port ${port} is free`);
    return;
  }
  console.log(`Port ${port} is in use, finding process...`);
  try {
    const result = execSync(
      `ps aux | grep -E "runServer-fork|metro.*${port}" | grep -v grep | grep -v kill-port | awk '{print $2}'`,
      { encoding: 'utf8' }
    );
    const pids = result.trim().split('\n').filter(Boolean);
    if (pids.length > 0) {
      console.log(`Killing ${pids.length} process(es): ${pids.join(', ')}`);
      pids.forEach(pid => {
        try { process.kill(parseInt(pid), 'SIGKILL'); } catch(e) {}
      });
    }
  } catch(e) {}
  console.log(`Port ${port} cleanup done`);
}

main();
