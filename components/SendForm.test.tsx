import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SendForm } from "./SendForm";

beforeEach(() => { vi.restoreAllMocks(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("SendForm", () => {
  it("switches recipient field when email channel is selected", () => {
    render(<SendForm />);
    expect(screen.getByPlaceholderText("받는 팩스번호")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "이메일" }));
    expect(screen.getByPlaceholderText("받는 이메일")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("제목 (선택)")).toBeInTheDocument();
  });

  it("shows a validation error for an invalid email", async () => {
    render(<SendForm />);
    fireEvent.click(screen.getByRole("button", { name: "이메일" }));
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.change(screen.getByPlaceholderText("받는 이메일"), { target: { value: "nope" } });
    fireEvent.change(screen.getByPlaceholderText("보낼 내용을 입력하세요"), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/이메일/));
  });

  it("submits email and polls status to success", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ jobId: "e1" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success" }) });
    vi.stubGlobal("fetch", fetchMock);

    render(<SendForm />);
    fireEvent.click(screen.getByRole("button", { name: "이메일" }));
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.change(screen.getByPlaceholderText("받는 이메일"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByPlaceholderText("보낼 내용을 입력하세요"), { target: { value: "안녕" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));

    await waitFor(() => expect(screen.getByText(/전송 성공/)).toBeInTheDocument(), { timeout: 3000 });
    expect(fetchMock).toHaveBeenCalledWith("/api/send", expect.objectContaining({ method: "POST" }));
  });
});
