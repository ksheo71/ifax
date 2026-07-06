import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FaxForm } from "./FaxForm";

beforeEach(() => { vi.restoreAllMocks(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("FaxForm", () => {
  it("shows validation error for empty number on submit", async () => {
    render(<FaxForm />);
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.click(screen.getByRole("button", { name: "팩스 보내기" }));
    await waitFor(() => expect(screen.getByText(/팩스번호/)).toBeInTheDocument());
  });

  it("submits text mode and polls until success", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ jobId: "j1" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success" }) });
    vi.stubGlobal("fetch", fetchMock);

    render(<FaxForm />);
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.change(screen.getByPlaceholderText("받는 팩스번호"), { target: { value: "02-1234-5678" } });
    fireEvent.change(screen.getByPlaceholderText("보낼 내용을 입력하세요"), { target: { value: "안녕" } });
    fireEvent.click(screen.getByRole("button", { name: "팩스 보내기" }));

    // NOTE: FaxForm polls every 1500ms (production interval, kept as specified in
    // the brief). RTL's `waitFor` default timeout is 1000ms, which is shorter than
    // the poll interval, so the first poll would never fire before waitFor gives up.
    // We use real timers here (no fake timers) and simply extend the waitFor
    // timeout so the real 1500ms interval has room to fire at least once.
    await waitFor(() => expect(screen.getByText(/전송 성공/)).toBeInTheDocument(), { timeout: 3000 });
    expect(fetchMock).toHaveBeenCalledWith("/api/fax", expect.objectContaining({ method: "POST" }));
  });
});
