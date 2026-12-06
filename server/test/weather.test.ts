import { afterEach, describe, expect, mock, test } from "bun:test";
import { fetchPollen, fetchWeather, pinnedSeason, pinnedWeather } from "../src/weather.ts";
import { stubFetch } from "./stub-fetch.ts";

afterEach(() => {
  mock.restore();
  delete process.env.SKY_WEATHER;
  delete process.env.SKY_SEASON;
});

/** Sets (or, without a value, unsets) `name` and asks `read`. */
const pinned =
  <T>(name: string, read: () => T) =>
  (value?: string): T => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
    return read();
  };

describe("weather", () => {
  test("reads Open-Meteo's current block", async () => {
    stubFetch(() => ({
      current: {
        weather_code: 61,
        precipitation: 1,
        cloud_cover: 90,
        wind_speed_10m: 6,
        wind_direction_10m: 250,
        temperature_2m: -2.5,
        visibility: 800,
      },
    }));
    const w = await fetchWeather();
    expect(w?.kind).toBe("rain");
    expect(w?.windDir).toBe(250);
    expect(w?.tempC).toBe(-2.5);
    expect(w?.visibilityM).toBe(800);
    stubFetch(() => ({ current: {} }));
    expect(await fetchWeather()).toBeNull();
  });

  test("asks for the temperature and visibility, and pollen from the air-quality API", async () => {
    const urls: string[] = [];
    stubFetch((url) => {
      urls.push(url);
      return {};
    });
    await fetchWeather();
    await fetchPollen();
    expect(urls[0]).toContain("temperature_2m");
    expect(urls[0]).toContain("visibility");
    expect(urls[1]).toStartWith("https://air-quality-api.open-meteo.com/");
    expect(urls[1]).toContain("birch_pollen");
  });

  test("reads the pollen", async () => {
    stubFetch(() => ({ current: { birch_pollen: 150, grass_pollen: 5 } }));
    expect(await fetchPollen()).toBe(1.5);
    stubFetch(() => ({ current: {} }));
    expect(await fetchPollen()).toBeNull();
  });

  test("SKY_WEATHER pins it", () => {
    const pin = pinned("SKY_WEATHER", pinnedWeather);
    expect(pin("snow")?.kind).toBe("snow");
    expect(pin("frost")?.tempC).toBeLessThan(0);
    expect(pin("pollen")?.pollen).toBeGreaterThanOrEqual(1);
    expect(pin()).toBeNull();
    expect(pin("nope")).toBeNull();
  });

  test("SKY_SEASON pins the town's season, by name or date", () => {
    const pin = pinned("SKY_SEASON", pinnedSeason);
    expect(pin("autumn")).toBe(pin("10-27"));
    expect(pin("01-01")).toBe(0);
    expect(pin()).toBeNull();
    expect(pin("monsoon")).toBeNull();
  });
});
