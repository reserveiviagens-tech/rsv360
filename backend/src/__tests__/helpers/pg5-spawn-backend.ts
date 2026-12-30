import { fork, type ChildProcess } from 'child_process';
import path from 'path';

export type Pg5BackendChild = {
  child: ChildProcess;
  stdout: string;
  stderr: string;
  waitForPort: () => Promise<number>;
  kill: () => void;
};

/** Fork pg5-mfa-backend with stdout/stderr piped (P04 v2 H1). */
export function spawnPg5Backend(env: NodeJS.ProcessEnv): Pg5BackendChild {
  const chunksOut: Buffer[] = [];
  const chunksErr: Buffer[] = [];
  const networkBlock = path.resolve(__dirname, 'pg5-review-block-network.cjs');
  const child = fork(path.resolve(__dirname, 'pg5-mfa-backend.cjs'), [], {
    env: { ...env },
    execArgv: ['--require', require.resolve('tsx/cjs'), '--require', networkBlock],
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  child.stdout?.on('data', (c: Buffer) => chunksOut.push(c));
  child.stderr?.on('data', (c: Buffer) => chunksErr.push(c));

  const waitForPort = () =>
    new Promise<number>((resolve, reject) => {
      child.once('message', (message) => resolve((message as { port: number }).port));
      child.once('exit', (code) => reject(new Error(`Test backend exited: ${code}`)));
    });

  return {
    child,
    get stdout() {
      return Buffer.concat(chunksOut).toString('utf8');
    },
    get stderr() {
      return Buffer.concat(chunksErr).toString('utf8');
    },
    waitForPort,
    kill() {
      if (child.exitCode === null) child.kill();
    },
  };
}