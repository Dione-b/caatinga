import {Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address} from '@stellar/stellar-sdk';

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- intentional: Client is both the typed interface and the ContractClient subclass that dispatches its methods via Proxy.
export interface Client {
  /**
   * Lets `spender` move up to `amount` of `owner`'s DV shares.
   */
  approve({ owner, spender, amount }: { owner: string | Address; spender: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * DV shares held by `id` (equal to the asset it can withdraw).
   */
  balance({ id }: { id: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  /**
   * Moves `amount` of the asset from `from` into the vault and mints `amount` DV to `from`.
   */
  deposit({ from, amount }: { from: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Sends `amount` DV shares from `from` to `to`.
   */
  transfer({ from, to, amount }: { from: string | Address; to: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Burns `amount` DV from `from` and sends `amount` of the asset back to `from`.
   */
  withdraw({ from, amount }: { from: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Asset units held by the vault.
   */
  total_assets(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  /**
   * `spender` moves `amount` of `owner`'s DV shares to `to`, using its allowance.
   */
  transfer_from({ spender, owner, to, amount }: { spender: string | Address; owner: string | Address; to: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
}

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- intentional: Client is both the typed interface and the ContractClient subclass that dispatches its methods via Proxy.
export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["AAAAAAAAADpMZXRzIGBzcGVuZGVyYCBtb3ZlIHVwIHRvIGBhbW91bnRgIG9mIGBvd25lcmAncyBEViBzaGFyZXMuAAAAAAAHYXBwcm92ZQAAAAADAAAAAAAAAAVvd25lcgAAAAAAABMAAAAAAAAAB3NwZW5kZXIAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAA==", "AAAAAAAAADxEViBzaGFyZXMgaGVsZCBieSBgaWRgIChlcXVhbCB0byB0aGUgYXNzZXQgaXQgY2FuIHdpdGhkcmF3KS4AAAAHYmFsYW5jZQAAAAABAAAAAAAAAAJpZAAAAAAAEwAAAAEAAAAL", "AAAAAAAAAFdNb3ZlcyBgYW1vdW50YCBvZiB0aGUgYXNzZXQgZnJvbSBgZnJvbWAgaW50byB0aGUgdmF1bHQgYW5kIG1pbnRzIGBhbW91bnRgIERWIHRvIGBmcm9tYC4AAAAAB2RlcG9zaXQAAAAAAgAAAAAAAAAEZnJvbQAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAA=", "AAAAAAAAAC1TZW5kcyBgYW1vdW50YCBEViBzaGFyZXMgZnJvbSBgZnJvbWAgdG8gYHRvYC4AAAAAAAAIdHJhbnNmZXIAAAADAAAAAAAAAARmcm9tAAAAEwAAAAAAAAACdG8AAAAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAA=", "AAAAAAAAAE1CdXJucyBgYW1vdW50YCBEViBmcm9tIGBmcm9tYCBhbmQgc2VuZHMgYGFtb3VudGAgb2YgdGhlIGFzc2V0IGJhY2sgdG8gYGZyb21gLgAAAAAAAAh3aXRoZHJhdwAAAAIAAAAAAAAABGZyb20AAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAA", "AAAAAAAAAB5Bc3NldCB1bml0cyBoZWxkIGJ5IHRoZSB2YXVsdC4AAAAAAAx0b3RhbF9hc3NldHMAAAAAAAAAAQAAAAs=", "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAEAAAAAAAAABWFzc2V0AAAAAAAAEwAAAAA=", "AAAAAAAAAE1gc3BlbmRlcmAgbW92ZXMgYGFtb3VudGAgb2YgYG93bmVyYCdzIERWIHNoYXJlcyB0byBgdG9gLCB1c2luZyBpdHMgYWxsb3dhbmNlLgAAAAAAAA10cmFuc2Zlcl9mcm9tAAAAAAAABAAAAAAAAAAHc3BlbmRlcgAAAAATAAAAAAAAAAVvd25lcgAAAAAAABMAAAAAAAAAAnRvAAAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAA"]),
      options
    );
  }

   static deploy<T = Client>({ asset }: { asset: string | Address }, options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Buffer | Uint8Array; address?: string; } & ({ wasmHash: Buffer | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({ asset }, options);
  }
  public readonly fromJSON = {
    approve : this.txFromJSON<void>,  balance : this.txFromJSON<bigint>,  deposit : this.txFromJSON<void>,  transfer : this.txFromJSON<void>,  withdraw : this.txFromJSON<void>,  total_assets : this.txFromJSON<bigint>,  transfer_from : this.txFromJSON<void>
  };

}