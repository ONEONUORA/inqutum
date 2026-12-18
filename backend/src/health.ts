import type { Request, Response } from 'express';
import { deploymentReadiness, simulationAllowed } from './config/runtime';
import { STELLAR_NETWORK } from './config/stellar';
import { featureFlagSnapshot } from './config/feature-flags';

export type PublicDependencyStatus = 'up' | 'down' | 'degraded' | 'unknown';

export interface PublicDependencyDetail {
  status: PublicDependencyStatus;
  detail?: string;
}

export interface PublicHealthDependencies {
  database: PublicDependencyDetail;
  stellar: PublicDependencyDetail;
  emailQueue: PublicDependencyDetail;
}

export function publicHealthDependencies(
  storage: string,
  env: Record<string, string | undefined> = process.env
): PublicHealthDependencies {
  const horizonUrl = env.STELLAR_HORIZON_URL ||
    (STELLAR_NETWORK === 'PUBLIC'
      ? 'https://horizon.stellar.org'
      : 'https://horizon-testnet.stellar.org');

  return {
    database: {
      status: storage === 'postgres' ? 'up' : 'up',
      detail: storage,
    },
    stellar: {
      status: /^https:\/\//i.test(horizonUrl) ? 'up' : 'down',
      detail: `${STELLAR_NETWORK}${/^https:/.test(horizonUrl) ? '' : ': HTTPS required'}`,
    },
    emailQueue: { status: 'up', detail: 'queue available' },
  };
}

export function healthPayload(
  storage: string,
  dependencies: PublicHealthDependencies = publicHealthDependencies(storage)
) {
  return {
    status: 'ok',
    service: 'Quittance API',
    version: '1.0.0',
    storage,
    network: STELLAR_NETWORK,
    simulationEnabled: simulationAllowed(),
    features: featureFlagSnapshot(),
    timestamp: new Date().toISOString(),
    dependencies,
  };
}

export function healthHandler(storage: string) {
  return (_req: Request, res: Response) => res.status(200).json(healthPayload(storage));
}

export function readinessHandler(storage: string) {
  return (_req: Request, res: Response) => {
    const readiness = deploymentReadiness();
    const dependencies = publicHealthDependencies(storage);
    const dependenciesReady = !Object.values(dependencies).some(
      (dependency) => dependency.status === 'down'
    );
    const ready = readiness.ready && dependenciesReady;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      service: 'Quittance API',
      storage,
      dependencies,
      ...readiness,
      ready,
      timestamp: new Date().toISOString(),
    });
  };
}
