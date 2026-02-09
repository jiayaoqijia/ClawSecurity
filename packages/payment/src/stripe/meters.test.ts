import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the client module
vi.mock("./client.js", () => ({
  getStripeClient: vi.fn(),
}));

const { getStripeClient } = await import("./client.js");
const { createLocMeter, reportUsage } = await import("./meters.js");

describe("createLocMeter", () => {
  const mockList = vi.fn();
  const mockCreate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStripeClient).mockReturnValue({
      billing: {
        meters: {
          list: mockList,
          create: mockCreate,
        },
        meterEvents: {
          create: vi.fn(),
        },
      },
    } as never);
  });

  it("returns existing meter when found", async () => {
    const existingMeter = {
      id: "meter_123",
      display_name: "lines_of_code_fixed",
      event_name: "lines_of_code_fixed",
    };
    mockList.mockResolvedValue({ data: [existingMeter] });

    const result = await createLocMeter();

    expect(result).toEqual(existingMeter);
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockList).toHaveBeenCalledWith({ limit: 100 });
  });

  it("creates a new meter when none exists", async () => {
    mockList.mockResolvedValue({ data: [] });
    const newMeter = {
      id: "meter_new",
      display_name: "lines_of_code_fixed",
    };
    mockCreate.mockResolvedValue(newMeter);

    const result = await createLocMeter();

    expect(result).toEqual(newMeter);
    expect(mockCreate).toHaveBeenCalledWith({
      display_name: "lines_of_code_fixed",
      event_name: "lines_of_code_fixed",
      default_aggregation: { formula: "sum" },
    });
  });

  it("creates new meter when existing meters have different names", async () => {
    mockList.mockResolvedValue({
      data: [{ display_name: "other_meter", id: "meter_other" }],
    });
    mockCreate.mockResolvedValue({ id: "meter_new" });

    await createLocMeter();

    expect(mockCreate).toHaveBeenCalled();
  });

  it("propagates Stripe API errors on list", async () => {
    mockList.mockRejectedValue(new Error("Stripe API error"));

    await expect(createLocMeter()).rejects.toThrow("Stripe API error");
  });

  it("propagates Stripe API errors on create", async () => {
    mockList.mockResolvedValue({ data: [] });
    mockCreate.mockRejectedValue(new Error("Rate limit exceeded"));

    await expect(createLocMeter()).rejects.toThrow("Rate limit exceeded");
  });
});

describe("reportUsage", () => {
  const mockMeterEventsCreate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStripeClient).mockReturnValue({
      billing: {
        meterEvents: {
          create: mockMeterEventsCreate,
        },
      },
    } as never);
  });

  it("reports usage with correct event payload", async () => {
    mockMeterEventsCreate.mockResolvedValue({ id: "evt_123" });

    await reportUsage("cus_test123", 42);

    expect(mockMeterEventsCreate).toHaveBeenCalledWith({
      event_name: "lines_of_code_fixed",
      payload: {
        stripe_customer_id: "cus_test123",
        value: "42",
      },
    });
  });

  it("converts locCount to string in payload", async () => {
    mockMeterEventsCreate.mockResolvedValue({ id: "evt_456" });

    await reportUsage("cus_abc", 0);

    expect(mockMeterEventsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ value: "0" }),
      }),
    );
  });

  it("propagates errors from Stripe", async () => {
    mockMeterEventsCreate.mockRejectedValue(new Error("Invalid customer"));

    await expect(reportUsage("cus_bad", 10)).rejects.toThrow(
      "Invalid customer",
    );
  });

  it("reports large locCount values correctly", async () => {
    mockMeterEventsCreate.mockResolvedValue({ id: "evt_large" });

    await reportUsage("cus_large", 999999);

    expect(mockMeterEventsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ value: "999999" }),
      }),
    );
  });

  it("always uses lines_of_code_fixed as event_name", async () => {
    mockMeterEventsCreate.mockResolvedValue({ id: "evt_name" });

    await reportUsage("cus_test", 1);

    const callArgs = mockMeterEventsCreate.mock.calls[0]![0];
    expect(callArgs.event_name).toBe("lines_of_code_fixed");
  });

  it("includes stripe_customer_id in payload", async () => {
    mockMeterEventsCreate.mockResolvedValue({ id: "evt_cid" });

    await reportUsage("cus_myid", 5);

    const callArgs = mockMeterEventsCreate.mock.calls[0]![0];
    expect(callArgs.payload.stripe_customer_id).toBe("cus_myid");
  });
});
