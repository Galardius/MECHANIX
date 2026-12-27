import type {DatabaseSync} from 'node:sqlite';

export interface ParsedMappingArgs {
  readonly db: string;
  readonly provider: string;
  readonly issuer: string;
  readonly subject: string;
  readonly userId: string;
  readonly mappedBy: string;
  readonly dryRun: boolean;
}

export interface MapLocalIdentityInput {
  readonly provider: string;
  readonly issuer: string;
  readonly subject: string;
  readonly userId: string;
  readonly mappedBy: string;
  readonly dryRun?: boolean;
  readonly nowIso?: string;
  readonly identityId?: string;
}

export interface MapLocalIdentityResult {
  readonly status: 'mapped' | 'already_mapped' | 'would_map';
  readonly identityId: string;
  readonly userId: string;
  readonly providerId: string;
  readonly issuer: string;
  readonly dryRun: boolean;
}

export function normalizeIssuer(raw: string): string;
export function validateIssuerUrl(raw: string): string;
export function parseMappingArgs(argv: readonly string[]): ParsedMappingArgs;
export function mapLocalIdentity(db: DatabaseSync, input: MapLocalIdentityInput): MapLocalIdentityResult;
