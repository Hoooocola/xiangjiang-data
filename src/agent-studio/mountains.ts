export const ranges = {
  dawang: {
    name: "大王山",
    district: "长沙 · 岳麓区",
    span: 5600,
    bank: 1,
    level: 27,
    scale: 5.7,
    bearing: 1.22,
    names: /大王山/g,
  },
  yuelu: {
    name: "岳麓山",
    district: "长沙 · 岳麓区",
    span: 6320,
    bank: 1,
    level: 26.5,
    scale: 4.1,
    bearing: 1.88,
    names: /岳[麓鹿]山|嶽麓山|麓山景区/g,
  },
  eyang: {
    name: "鹅羊山",
    district: "长沙 · 开福区",
    span: 3480,
    bank: -1,
    level: 26.5,
    scale: 5.3,
    bearing: -1.23,
    names: /[鹅鵝][羊杨楊]山/g,
  },
  zhao: {
    name: "昭山",
    district: "湘潭 · 岳塘区",
    span: 3980,
    bank: -1,
    level: 27,
    scale: 4.6,
    bearing: -1.9,
    names: /昭山/g,
  },
} as const;
export type Mountain = keyof typeof ranges;
export const mountains = Object.keys(ranges) as Mountain[];
export type Motion = "off" | "light" | "full";
export type Focus = { id: Mountain; locked: boolean; message: string };
export function locate(text: string, previous: Focus): Focus {
  const question = text.normalize("NFKC").replace(/\s+/g, "");
  const ids = mountains.filter((id) =>
    [...question.matchAll(ranges[id].names)].some(
      (match) =>
        !/(?:不是|不看|不要|排除|不是说|不用看|别看)$/.test(
          question.slice(0, match.index),
        ),
    ),
  );
  if (ids.length > 1)
    return { ...previous, message: "涉及多座山，可点山名切换查看" };
  const id = ids[0];
  if (!id)
    return {
      ...previous,
      message:
        /[\u4e00-\u9fff]{1,6}山(?:有|的|怎|在|地|[？?]|$)/.test(question) &&
        !/(这座山|此山|该山)/.test(question)
          ? "未匹配山体，保留原视角"
          : "",
    };
  if (previous.locked && previous.id !== id)
    return { ...previous, message: "当前山体已锁定，点山名可解锁" };
  return { ...previous, id, message: "" };
}
export const gridSize = 217;
export const extent = 25;
export const attribution =
  "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.";
