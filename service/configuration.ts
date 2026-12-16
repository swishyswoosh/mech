import type { ServiceOptions } from './serviceRuntime.ts';
import type { BluezConfig } from './bluezTransport.ts';
import type { EspHomeConfig } from './espHomeTransport.ts';

type TransportIdentity = 'address' | 'droidId' | 'name';
export interface EnrolledDroid {
  id: string;
  name: string;
  address: string;
  automationWake?: boolean;
  bluetooth?: Omit<BluezConfig, TransportIdentity>;
  proxy?: Omit<EspHomeConfig, TransportIdentity | 'encryptionKey'> & { encryptionKeyEnv: string };
}
/** JSON file shape; authentication and transport constructors retain their runtime validation. */
export interface ServiceConfiguration extends Omit<
  ServiceOptions,
  'database' | 'droids' | 'store'
> {
  database?: string;
  host?: string;
  port?: number;
  allowLan?: boolean;
  droids: EnrolledDroid[];
}
