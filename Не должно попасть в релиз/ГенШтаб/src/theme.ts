import { theme, type ThemeConfig } from "antd";

export const appTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: "#d7ad5f",
    colorInfo: "#d7ad5f",
    colorSuccess: "#69c391",
    colorWarning: "#e3b95f",
    colorError: "#e27a7a",
    colorBgBase: "#0b1110",
    colorBgLayout: "#0b1110",
    colorBgContainer: "#111a16",
    colorBgElevated: "#16211c",
    colorBorder: "#2a3832",
    colorBorderSecondary: "#1f2b26",
    colorText: "#e8e4d7",
    colorTextSecondary: "#a3aea4",
    colorTextTertiary: "#7e8c82",
    borderRadius: 6,
    fontSize: 13,
    controlHeight: 32,
    fontFamily: '"Segoe UI", Tahoma, Arial, sans-serif',
  },
  components: {
    Layout: {
      bodyBg: "#0b1110",
      siderBg: "#0e1613",
      headerBg: "#0e1613",
    },
    Menu: {
      darkItemBg: "#0e1613",
      darkSubMenuItemBg: "#0e1613",
      darkItemColor: "#a9b4aa",
      darkItemHoverColor: "#ede7d8",
      darkItemHoverBg: "rgba(255, 255, 255, 0.045)",
      darkItemSelectedBg: "rgba(215, 173, 95, 0.14)",
      darkItemSelectedColor: "#f0cf8c",
      itemHeight: 38,
      itemBorderRadius: 6,
      itemMarginInline: 8,
    },
    Table: {
      headerBg: "#14201b",
      headerColor: "#b8c2b9",
      rowHoverBg: "#15221d",
    },
  },
};
