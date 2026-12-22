import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge, statusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/layout/page";

describe("UI primitives", () => {
  it("renders a button with its label", () => {
    render(<Button>Click me</Button>);
    expect(screen.getByRole("button", { name: "Click me" })).toBeInTheDocument();
  });

  it("renders a badge with a status tone", () => {
    render(<Badge tone={statusTone("APPROVED")}>Approved</Badge>);
    expect(screen.getByText("Approved")).toBeInTheDocument();
  });

  it("maps statuses to sensible tones", () => {
    expect(statusTone("VOTING_OPEN")).toBe("green");
    expect(statusTone("PENDING")).toBe("amber");
    expect(statusTone("REJECTED")).toBe("rose");
    expect(statusTone("DRAFT")).toBe("slate");
  });

  it("renders an empty state", () => {
    render(<EmptyState title="Nothing here" description="Try again" />);
    expect(screen.getByRole("heading", { name: "Nothing here" })).toBeInTheDocument();
  });

  it("renders a page header with actions", () => {
    render(<PageHeader title="Awards" description="All awards" actions={<Button>New</Button>} />);
    expect(screen.getByRole("heading", { name: "Awards" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
  });

  it("renders a skeleton", () => {
    const { container } = render(<Skeleton className="h-10" />);
    expect(container.firstChild).toHaveClass("animate-pulse");
  });
});
