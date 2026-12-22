"use client";

import React from "react";
import { formatMoney } from "@/lib/utils";

export interface GiftCardEmailDesign {
  assetUrl: string | null;
  customImage: string | null;
  backgroundImageUrl?: string | null;
  logoUrl?: string | null;
  title: string;
  titleColor: string;
  cardColor: string;
  additionalContent?: string;
  redeemButtonText: string;
  redeemButtonColor: string;
  redeemButtonTextColor: string;
}

export interface GiftCardEmailFormData {
  amount: number;
  recipientName: string;
  recipientEmail?: string;
  senderName?: string;
  senderEmail?: string;
  personalMessage: string;
  isGift?: boolean;
  expiryPeriodDays?: number;
  businessName?: string | null;
  design: GiftCardEmailDesign;
}

interface GiftCardEmailProps {
  formData: GiftCardEmailFormData;
  /**
   * Renders the placeholder token that the API replaces with the issued code
   * when building the delivery email.
   */
  embedCodeToken?: boolean;
  /**
   * Preview mode on the purchase page. Shows masked values that mirror the
   * delivered email and prevents the redeem link from navigating away.
   */
  preview?: boolean;
  /** Optional override for the expiry label shown on the card. */
  expiryLabel?: string | null;
}

const labelStyle: React.CSSProperties = {
  fontSize: "10px",
  fontWeight: 700,
  letterSpacing: "1.5px",
  textTransform: "uppercase",
  opacity: 0.7,
};

const GiftCardEmail = ({
  formData,
  embedCodeToken = false,
  preview = false,
  expiryLabel: expiryLabelOverride,
}: GiftCardEmailProps) => {
  const { design, isGift = true } = formData;
  const backgroundImage =
    design.customImage || design.assetUrl || design.backgroundImageUrl || null;
  const textShadow = backgroundImage
    ? "0 1px 2px rgba(0, 0, 0, 0.45)"
    : undefined;

  const expiryLabel =
    expiryLabelOverride !== undefined
      ? expiryLabelOverride
      : formData.expiryPeriodDays
        ? (() => {
            const expiry = new Date();
            expiry.setDate(
              expiry.getDate() + Number(formData.expiryPeriodDays),
            );
            return `${String(expiry.getMonth() + 1).padStart(2, "0")}/${String(
              expiry.getFullYear(),
            ).slice(-2)}`;
          })()
        : null;

  const businessName = formData.businessName?.trim() || "";
  const senderName =
    formData.senderName?.trim() || businessName || "MCOM Mall";
  const recipientName =
    formData.recipientName?.trim() || (preview ? "Recipient Name" : "there");
  const recipientEmail =
    formData.recipientEmail?.trim() ||
    (preview ? "recipient@example.com" : "");

  const codeDisplay = embedCodeToken
    ? "GEN_GIFT_CARD_CODE"
    : preview
      ? "•••• •••• •••• ••••"
      : "4000 1234 5678 9010";

  const rootStyle: React.CSSProperties = {
    fontFamily: "Arial, Helvetica, sans-serif",
    color: "#1f2937",
    width: "100%",
    maxWidth: "100%",
    margin: "0 auto",
    boxSizing: "border-box",
  };

  const cardCellStyle: React.CSSProperties = {
    backgroundColor: design.cardColor || "#f0f0f0",
    backgroundImage: backgroundImage
      ? `linear-gradient(to top, rgba(0, 0, 0, 0.7) 0%, rgba(0, 0, 0, 0.2) 55%, rgba(0, 0, 0, 0.35) 100%), url(${backgroundImage})`
      : undefined,
    backgroundSize: "cover",
    backgroundPosition: "center",
    padding: "22px",
    color: design.titleColor,
  };

  return (
    <div style={rootStyle} data-gift-card-email="true">
      <p style={{ margin: "0 0 12px", fontSize: "15px", lineHeight: 1.6 }}>
        Hi {recipientName},
      </p>
      <p style={{ margin: "0 0 18px", fontSize: "15px", lineHeight: 1.6 }}>
        {isGift ? (
          <>
            <strong>{senderName}</strong> has sent you a gift card
            {businessName ? (
              <>
                {" "}
                from <strong>{businessName}</strong>
              </>
            ) : null}
            .
          </>
        ) : (
          <>
            Here is your gift card
            {businessName ? (
              <>
                {" "}
                from <strong>{businessName}</strong>
              </>
            ) : null}
            .
          </>
        )}
      </p>

      <table
        role="presentation"
        width="100%"
        cellPadding={0}
        cellSpacing={0}
        border={0}
        style={{
          width: "100%",
          borderCollapse: "separate",
          borderSpacing: 0,
          borderRadius: "18px",
          overflow: "hidden",
          backgroundColor: design.cardColor || "#f0f0f0",
          border: "1px solid rgba(15, 23, 42, 0.08)",
        }}
      >
        <tbody>
          <tr>
            <td style={cardCellStyle}>
              <table
                role="presentation"
                width="100%"
                cellPadding={0}
                cellSpacing={0}
                border={0}
              >
                <tbody>
                  <tr>
                    <td style={{ verticalAlign: "top", paddingRight: "12px" }}>
                      <div
                        style={{
                          ...labelStyle,
                          color: design.titleColor,
                          textShadow,
                        }}
                      >
                        Gift Card
                      </div>
                      <div
                        style={{
                          marginTop: "4px",
                          fontSize: "22px",
                          fontWeight: 700,
                          lineHeight: 1.2,
                          color: design.titleColor,
                          textShadow,
                        }}
                      >
                        {design.title || "Gift Card"}
                      </div>
                      {design.additionalContent ? (
                        <div
                          style={{
                            marginTop: "4px",
                            fontSize: "12px",
                            lineHeight: 1.45,
                            opacity: 0.85,
                            color: design.titleColor,
                            textShadow,
                          }}
                        >
                          {design.additionalContent}
                        </div>
                      ) : null}
                    </td>
                    {design.logoUrl ? (
                      <td
                        style={{
                          width: "46px",
                          verticalAlign: "top",
                          textAlign: "right",
                        }}
                      >
                        <div
                          style={{
                            width: "44px",
                            height: "44px",
                            boxSizing: "border-box",
                            borderRadius: "10px",
                            backgroundColor: "rgba(255, 255, 255, 0.95)",
                            padding: "5px",
                          }}
                        >
                          <img
                            src={design.logoUrl}
                            alt=""
                            width={34}
                            height={34}
                            style={{
                              display: "block",
                              width: "34px",
                              height: "34px",
                              maxWidth: "34px",
                              maxHeight: "34px",
                              objectFit: "contain",
                              margin: "0 auto",
                            }}
                          />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                </tbody>
              </table>

              <div
                style={{
                  marginTop: "22px",
                  fontFamily:
                    "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace",
                  fontSize: "19px",
                  fontWeight: 700,
                  letterSpacing: "2px",
                  color: design.titleColor,
                  opacity: 0.9,
                  textShadow,
                  wordBreak: "break-word",
                }}
              >
                {codeDisplay}
              </div>

              <table
                role="presentation"
                width="100%"
                cellPadding={0}
                cellSpacing={0}
                border={0}
                style={{ width: "100%", marginTop: "20px" }}
              >
                <tbody>
                  <tr>
                    <td style={{ verticalAlign: "bottom", width: "38%" }}>
                      <div
                        style={{
                          ...labelStyle,
                          color: design.titleColor,
                          textShadow,
                        }}
                      >
                        Card Holder
                      </div>
                      <div
                        style={{
                          marginTop: "2px",
                          fontSize: "14px",
                          fontWeight: 600,
                          color: design.titleColor,
                          textShadow,
                          wordBreak: "break-word",
                        }}
                      >
                        {recipientName}
                      </div>
                    </td>
                    <td
                      style={{
                        verticalAlign: "bottom",
                        textAlign: "center",
                        width: "26%",
                      }}
                    >
                      <div
                        style={{
                          ...labelStyle,
                          color: design.titleColor,
                          textShadow,
                        }}
                      >
                        Expires
                      </div>
                      <div
                        style={{
                          marginTop: "2px",
                          fontSize: "14px",
                          fontWeight: 600,
                          color: design.titleColor,
                          textShadow,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {expiryLabel || "No expiry"}
                      </div>
                    </td>
                    <td
                      style={{
                        verticalAlign: "bottom",
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "24px",
                          fontWeight: 800,
                          lineHeight: 1.1,
                          color: design.titleColor,
                          textShadow,
                        }}
                      >
                        {formatMoney(formData.amount)}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      {isGift ? (
        <>
          <div
            style={{
              marginTop: "16px",
              padding: "14px 16px",
              borderRadius: "12px",
              border: "1px solid #e5e7eb",
              backgroundColor: "#f9fafb",
            }}
          >
            <table
              role="presentation"
              width="100%"
              cellPadding={0}
              cellSpacing={0}
              border={0}
              style={{ width: "100%" }}
            >
              <tbody>
                <tr>
                  <td style={{ verticalAlign: "top" }}>
                    <div
                      style={{
                        ...labelStyle,
                        color: "#6b7280",
                      }}
                    >
                      To
                    </div>
                    <div
                      style={{
                        marginTop: "2px",
                        fontSize: "14px",
                        fontWeight: 700,
                        color: "#1f2937",
                      }}
                    >
                      {recipientName}
                    </div>
                    {recipientEmail ? (
                      <div
                        style={{
                          marginTop: "2px",
                          fontSize: "13px",
                          color: "#4b5563",
                          wordBreak: "break-all",
                        }}
                      >
                        {recipientEmail}
                      </div>
                    ) : null}
                  </td>
                  <td
                    style={{
                      verticalAlign: "top",
                      textAlign: "right",
                    }}
                  >
                    <div
                      style={{
                        ...labelStyle,
                        color: "#6b7280",
                      }}
                    >
                      From
                    </div>
                    <div
                      style={{
                        marginTop: "2px",
                        fontSize: "14px",
                        fontWeight: 700,
                        color: "#1f2937",
                      }}
                    >
                      {senderName}
                    </div>
                    {formData.senderEmail ? (
                      <div
                        style={{
                          marginTop: "2px",
                          fontSize: "13px",
                          color: "#4b5563",
                          wordBreak: "break-all",
                        }}
                      >
                        {formData.senderEmail}
                      </div>
                    ) : null}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {formData.personalMessage || preview ? (
            <div
              style={{
                marginTop: "12px",
                padding: "14px 16px",
                borderRadius: "12px",
                border: "1px solid #e5e7eb",
                backgroundColor: "#ffffff",
              }}
            >
              <div
                style={{
                  ...labelStyle,
                  color: "#6b7280",
                }}
              >
                Personal message
              </div>
              <div
                style={{
                  marginTop: "6px",
                  fontSize: "14px",
                  fontStyle: "italic",
                  lineHeight: 1.6,
                  color: "#374151",
                  whiteSpace: "pre-wrap",
                }}
              >
                {formData.personalMessage ||
                  "Your personal message will appear here..."}
              </div>
              {formData.personalMessage ? (
                <div
                  style={{
                    marginTop: "8px",
                    fontSize: "12px",
                    color: "#6b7280",
                  }}
                >
                  — {senderName}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      ) : (
        <div
          style={{
            marginTop: "16px",
            padding: "14px 16px",
            borderRadius: "12px",
            border: "1px solid #fed7aa",
            backgroundColor: "#fff7ed",
            color: "#374151",
            fontSize: "13px",
            lineHeight: 1.6,
          }}
        >
          <div style={{ fontWeight: 700, color: "#1f2937" }}>For You</div>
          <div style={{ marginTop: "2px" }}>
            {preview
              ? "This gift card will be added to your account after purchase."
              : "This gift card has been added to your account."}
          </div>
        </div>
      )}

      <div style={{ marginTop: "22px", textAlign: "center" }}>
        <a
          href="#"
          onClick={
            preview
              ? (event) => {
                  event.preventDefault();
                }
              : undefined
          }
          style={{
            display: "block",
            width: "100%",
            boxSizing: "border-box",
            padding: "14px 18px",
            borderRadius: "12px",
            backgroundColor: design.redeemButtonColor,
            color: design.redeemButtonTextColor,
            fontWeight: 700,
            fontSize: "15px",
            textAlign: "center",
            textDecoration: "none",
          }}
        >
          {design.redeemButtonText || "Redeem Gift"}
        </a>
      </div>
    </div>
  );
};

export default GiftCardEmail;
