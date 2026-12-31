import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fixtures as f, renderAt } from "../../test/render";

const merge = {
  id: "x1", kind: "merge", item_type: "event", item_id: "e1", rationale: "Ta sama wycieczka.", created_at: "2026-10-07T18:00:00Z", undone_at: null,
  before: { item: { title: "Bal" }, merged: { title: "Bal jesienny" } },
};

describe("Porządki", () => {
  it("pokazuje połączenie z uzasadnieniem i cofa je", async () => {
    renderAt("/admin/porzadki", {
      admin: true,
      tables: { cleanup_actions: [merge] },
      rpc: { admin_undo_cleanup: (args, tables) => void (tables.cleanup_actions = tables.cleanup_actions!.map((c) => (c.id === args.p_id ? { ...c, undone_at: "2026-10-08T08:00:00Z" } : c))) },
    });
    const card = await screen.findByRole("listitem", { name: "Połączono „Bal jesienny” z „Bal”" });
    expect(card).toHaveTextContent("Ta sama wycieczka.");
    await userEvent.click(within(card).getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByText("Cofnięte")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cofnij" })).not.toBeInTheDocument();
  });

  it("wyjaśnia, dlaczego nie da się cofnąć", async () => {
    renderAt("/admin/porzadki", { admin: true, tables: { cleanup_actions: [merge] }, rpcError: "Od tego czasu coś się tu zmieniło." });
    await userEvent.click(await screen.findByRole("button", { name: "Cofnij" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Od tego czasu coś się tu zmieniło.");
  });

  it("członek rodziny nie wejdzie na stronę", async () => {
    renderAt("/admin/porzadki", { tables: { cleanup_actions: [merge] } });
    expect(await screen.findByRole("navigation", { name: /./ })).toBeInTheDocument();
    expect(screen.queryByText("Ta sama wycieczka.")).not.toBeInTheDocument();
  });
});

describe("Połączone wydarzenie", () => {
  it("prowadzi do pozostającego zamiast pisać „Odwołane”", async () => {
    renderAt("/kalendarz/wydarzenie/e2", {
      tables: { wa_groups: f.groups, events: [f.event(), f.event({ id: "e2", title: "Bal jesienny", status: "cancelled", merged_into: "e1" })] },
    });
    expect(await screen.findByRole("link", { name: "Bal" })).toHaveAttribute("href", "/kalendarz/wydarzenie/e1");
    expect(screen.queryByText("Odwołane")).not.toBeInTheDocument();
  });
});
