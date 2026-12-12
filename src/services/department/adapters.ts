import type { DepartmentType } from '../../types/models';

export interface OfficialDispatchPayload {
  notificationId: string;
  incidentId: string;
  departmentType: DepartmentType;
  emergencyCategory: string;
  emergencyDescription: string;
  timestamp: number;
}

export interface DepartmentIntegrationAdapter {
  readonly departmentType: DepartmentType;
  readonly adapterName: string;
  readonly enabled: false;
  readonly configured: false;
  readonly readinessNote: string;
  dispatchOfficialAlert(payload: OfficialDispatchPayload): Promise<never>;
}

function createDisabledError(adapterName: string): Error {
  return new Error(
    `${adapterName} is disabled and unconfigured for this hackathon prototype. ` +
      'Official integration requires department authorization, verified channels, security review, and explicit configuration.'
  );
}

/**
 * Modular stub for future authorized Police dispatch integration.
 * Intentionally disabled and unconfigured — no real API endpoints, numbers, or credentials.
 */
export class PoliceDepartmentAdapter implements DepartmentIntegrationAdapter {
  readonly departmentType: DepartmentType = 'POLICE';
  readonly adapterName = 'PoliceDepartmentAdapter';
  readonly enabled = false as const;
  readonly configured = false as const;
  readonly readinessNote =
    'Disabled (Hackathon Simulation Only). Future live dispatch requires official Police CAD authorization.';

  async dispatchOfficialAlert(_payload: OfficialDispatchPayload): Promise<never> {
    throw createDisabledError(this.adapterName);
  }
}

/**
 * Modular stub for future authorized Fire & Rescue dispatch integration.
 * Intentionally disabled and unconfigured.
 */
export class FireDepartmentAdapter implements DepartmentIntegrationAdapter {
  readonly departmentType: DepartmentType = 'FIRE';
  readonly adapterName = 'FireDepartmentAdapter';
  readonly enabled = false as const;
  readonly configured = false as const;
  readonly readinessNote =
    'Disabled (Hackathon Simulation Only). Future live dispatch requires official Fire Station authorization.';

  async dispatchOfficialAlert(_payload: OfficialDispatchPayload): Promise<never> {
    throw createDisabledError(this.adapterName);
  }
}

/**
 * Modular stub for future authorized Medical / EMS dispatch integration.
 * Intentionally disabled and unconfigured.
 */
export class MedicalDepartmentAdapter implements DepartmentIntegrationAdapter {
  readonly departmentType: DepartmentType = 'MEDICAL';
  readonly adapterName = 'MedicalDepartmentAdapter';
  readonly enabled = false as const;
  readonly configured = false as const;
  readonly readinessNote =
    'Disabled (Hackathon Simulation Only). Future live dispatch requires official EMS/Ambulance authorization.';

  async dispatchOfficialAlert(_payload: OfficialDispatchPayload): Promise<never> {
    throw createDisabledError(this.adapterName);
  }
}

export const OFFICIAL_DEPARTMENT_ADAPTERS: Record<DepartmentType, DepartmentIntegrationAdapter> = {
  POLICE: new PoliceDepartmentAdapter(),
  FIRE: new FireDepartmentAdapter(),
  MEDICAL: new MedicalDepartmentAdapter(),
};
