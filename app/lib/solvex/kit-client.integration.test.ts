// Integration tests of the REAL adapter (`createKitSolvexClient`) against the real
// Solvex program on a local validator. Skipped unless SOLVEX_LOCALNET_RPC is set;
// run it with `bash app/test/localnet/run.sh`.
import type { Address } from "@solana/kit";
import { beforeAll, describe, expect, it } from "vitest";
import {
  EstadoAcuerdo,
  EstadoBoveda,
  ModoExcedente,
  TipoBoveda,
} from "../../generated/solvex";
import {
  balanceOf,
  expectProgramError,
  newWallet,
  nowSeconds,
  setupLocalnet,
  usdc,
  waitForChainTime,
  type Localnet,
} from "../../test/localnet/helpers";

// Local validator (app/test/localnet/run.sh) or devnet (app/test/devnet/run.sh).
const RPC =
  process.env.SOLVEX_INTEGRATION_RPC ?? process.env.SOLVEX_LOCALNET_RPC;

// Program error codes (anchor/programs/solvex/src/errors.rs) and Anchor's ConstraintHasOne.
const NOT_A_MEMBER = 6016;
const RELEASE_CONDITIONS_NOT_MET = 6019;
const DESTINATION_NOT_ALLOWED = 6034;
const CONSTRAINT_HAS_ONE = 2001;

describe.skipIf(!RPC)("createKitSolvexClient against the real program", () => {
  let net: Localnet;

  beforeAll(async () => {
    net = await setupLocalnet(
      RPC!,
      process.env.SOLVEX_LOCALNET_MINT as Address | undefined
    );
  }, 60_000);

  it("SolarSplit 'Depto 3B': parts, overpayment, liberar and reintegrar_excedente", async () => {
    const [ana, beto, caro, landlord, outsider] = await Promise.all([
      newWallet(net, usdc(200)),
      newWallet(net, usdc(200)),
      newWallet(net, usdc(200)),
      newWallet(net),
      newWallet(net, usdc(50)),
    ]);
    const vencimiento = nowSeconds() + 25n;
    const { boveda } = await ana.client.crearBoveda({
      id: BigInt(Date.now()),
      tipo: TipoBoveda.SolarSplit,
      nombre: "Depto 3B",
      destinatario: landlord.address,
      montoMeta: usdc(300),
      vencimiento,
      diasGracia: 3,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [ana, beto, caro].map((m) => ({
        wallet: m.address,
        cuota: usdc(100),
      })),
    });

    const created = await ana.client.getBoveda(boveda);
    expect(created?.data.estado).toBe(EstadoBoveda.Activa);
    expect(created?.data.miembros).toHaveLength(3);

    // Contributions in parts; Caro pays 120.
    await ana.client.aportar({ boveda, monto: usdc(100) });
    await beto.client.aportar({ boveda, monto: usdc(40) });
    await beto.client.aportar({ boveda, monto: usdc(60) });
    await caro.client.aportar({ boveda, monto: usdc(120) });

    const funded = await ana.client.getBoveda(boveda);
    expect(funded?.data.totalAportado).toBe(usdc(320));
    expect(
      funded?.data.miembros.find((m) => m.wallet === caro.address)?.aportado
    ).toBe(usdc(120));
    expect(await balanceOf(net, boveda)).toBe(usdc(320));

    // Negative paths.
    await expectProgramError(
      outsider.client.aportar({ boveda, monto: usdc(10) }),
      NOT_A_MEMBER
    );
    await expectProgramError(
      beto.client.liberar({ boveda }),
      RELEASE_CONDITIONS_NOT_MET
    );

    await waitForChainTime(net, vencimiento + 1n);
    await beto.client.liberar({ boveda });

    expect(await balanceOf(net, landlord.address)).toBe(usdc(300));
    expect(await balanceOf(net, boveda)).toBe(usdc(20));
    expect((await ana.client.getBoveda(boveda))?.data.estado).toBe(
      EstadoBoveda.Liberada
    );

    const caroBefore = await balanceOf(net, caro.address);
    await ana.client.reintegrarExcedente({ boveda, miembro: caro.address });
    expect(await balanceOf(net, caro.address)).toBe(caroBefore + usdc(20));
    expect(await balanceOf(net, boveda)).toBe(0n);
  }, 120_000);

  it("SolarExchange: agent route, blocked diversion, confirmar_entrega splits 60/40", async () => {
    const [payer, lucia, agent, landlord, attacker] = await Promise.all([
      newWallet(net, usdc(300)),
      newWallet(net),
      newWallet(net),
      newWallet(net),
      newWallet(net),
    ]);
    const idBase = BigInt(Date.now());
    const later = nowSeconds() + 3600n;

    // Lucia's pool ("Depto 3B") and goal ("Notebook"); she is a member of both.
    const { boveda: pool } = await lucia.client.crearBoveda({
      id: idBase,
      tipo: TipoBoveda.SolarSplit,
      nombre: "Depto 3B",
      destinatario: landlord.address,
      montoMeta: usdc(300),
      vencimiento: later,
      diasGracia: 3,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [
        { wallet: lucia.address, cuota: usdc(100) },
        { wallet: attacker.address, cuota: usdc(100) },
        { wallet: agent.address, cuota: usdc(100) },
      ],
    });
    const { boveda: goal } = await lucia.client.crearBoveda({
      id: idBase + 1n,
      tipo: TipoBoveda.SolarVault,
      nombre: "Notebook",
      destinatario: lucia.address,
      montoMeta: usdc(900),
      vencimiento: later,
      diasGracia: 0,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [{ wallet: lucia.address, cuota: usdc(900) }],
    });
    // Payee vault with the agent policy: only Lucia's wallet is an allowed destination.
    const { boveda: exchange } = await lucia.client.crearBoveda({
      id: idBase + 2n,
      tipo: TipoBoveda.SolarExchange,
      nombre: "Lucia cobros",
      destinatario: lucia.address,
      montoMeta: 0n,
      vencimiento: 0n,
      diasGracia: 0,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      miembros: [{ wallet: lucia.address, cuota: 1n }],
      agente: agent.address,
      destinosPermitidos: [lucia.address],
      montoMaximo: usdc(1000),
    });
    const politica = await lucia.client.getPolitica(exchange);
    expect(politica?.data.agente).toBe(agent.address);

    const { regla } = await lucia.client.crearRegla({
      destinos: [
        { destino: pool, bps: 6000 },
        { destino: goal, bps: 4000 },
      ],
    });
    const rule = await lucia.client.getRegla(lucia.address);
    expect(rule?.address).toBe(regla);
    expect(rule?.data.destinos.map((d) => d.bps)).toEqual([6000, 4000]);

    const { acuerdo } = await payer.client.crearAcuerdo({
      id: idBase + 3n,
      cobrador: lucia.address,
      bovedaCobrador: exchange,
      monto: usdc(300),
      monedaOrigen: "EURC",
      monedaDestino: "USDC",
      plazo: later,
    });
    expect(await balanceOf(net, payer.address)).toBe(0n);
    expect(await balanceOf(net, acuerdo)).toBe(usdc(300));

    await lucia.client.aceptarAcuerdo({ acuerdo });

    // Only the agent may register a route, and only to an allowed destination.
    await expectProgramError(
      payer.client.ejecutarRuta({
        acuerdo,
        rutaId: "sepa",
        destino: lucia.address,
      }),
      CONSTRAINT_HAS_ONE
    );
    await expectProgramError(
      agent.client.ejecutarRuta({
        acuerdo,
        rutaId: "send-all",
        destino: attacker.address,
      }),
      DESTINATION_NOT_ALLOWED
    );
    await agent.client.ejecutarRuta({
      acuerdo,
      rutaId: "eurc-sepa-usdc",
      destino: lucia.address,
    });
    const routed = await lucia.client.getAcuerdo(acuerdo);
    expect(routed?.data.estado).toBe(EstadoAcuerdo.RutaRegistrada);
    expect(await balanceOf(net, acuerdo)).toBe(usdc(300));

    // Only the payee confirms; the escrow goes through the split rule in one transaction.
    await expectProgramError(
      payer.client.confirmarEntrega({ acuerdo }),
      CONSTRAINT_HAS_ONE
    );
    await lucia.client.confirmarEntrega({ acuerdo });

    expect(await balanceOf(net, pool)).toBe(usdc(180));
    expect(await balanceOf(net, goal)).toBe(usdc(120));
    expect(await balanceOf(net, lucia.address)).toBe(0n);
    expect((await lucia.client.getBoveda(pool))?.data.totalAportado).toBe(
      usdc(180)
    );
    expect((await lucia.client.getBoveda(goal))?.data.totalAportado).toBe(
      usdc(120)
    );
    expect(await lucia.client.getAcuerdo(acuerdo)).toBeNull();

    // The agreement is closed: no refund is possible any more.
    await expect(payer.client.reembolsarAcuerdo({ acuerdo })).rejects.toThrow();
    expect(await balanceOf(net, payer.address)).toBe(0n);
  }, 120_000);

  it("repartir_cobro splits the owner's balance across her vaults without extra accounts", async () => {
    const [lucia, landlord] = await Promise.all([
      newWallet(net, usdc(100)),
      newWallet(net),
    ]);
    const idBase = BigInt(Date.now()) + 100n;
    const later = nowSeconds() + 3600n;
    const base = {
      destinatario: lucia.address,
      diasGracia: 0,
      periodo: 0n,
      modoExcedente: ModoExcedente.Reintegrar,
      vencimiento: later,
    };
    const { boveda: pool } = await lucia.client.crearBoveda({
      ...base,
      id: idBase,
      tipo: TipoBoveda.SolarSplit,
      nombre: "Depto 3B",
      destinatario: landlord.address,
      montoMeta: usdc(100),
      miembros: [{ wallet: lucia.address, cuota: usdc(100) }],
    });
    const { boveda: goal } = await lucia.client.crearBoveda({
      ...base,
      id: idBase + 1n,
      tipo: TipoBoveda.SolarVault,
      nombre: "Notebook",
      montoMeta: usdc(900),
      miembros: [{ wallet: lucia.address, cuota: usdc(900) }],
    });
    await lucia.client.crearRegla({
      destinos: [
        { destino: pool, bps: 7000 },
        { destino: goal, bps: 3000 },
      ],
    });

    await lucia.client.repartirCobro({ monto: usdc(100) });

    expect(await balanceOf(net, pool)).toBe(usdc(70));
    expect(await balanceOf(net, goal)).toBe(usdc(30));
    expect(await balanceOf(net, lucia.address)).toBe(0n);
    expect((await lucia.client.getBoveda(goal))?.data.totalAportado).toBe(
      usdc(30)
    );
  }, 60_000);
});
