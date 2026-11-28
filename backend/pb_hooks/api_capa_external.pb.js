/**
 * External CAPA collaborator routes (PocketBase 0.22 JSVM).
 *
 *   POST /api/fieldops/capa-external/open   { token, code }
 *   POST /api/fieldops/capa-external/submit { token, code, payload, documents? }
 *   POST /api/fieldops/capa-external/upload { token, code, kind, dataBase64, filename?, mimeType? }
 *
 * NOTE (0.22 JSVM): all helpers are inlined per callback.
 */
routerAdd("POST", "/api/fieldops/capa-external/:action", (c) => {
    const action = String(c.pathParam("action") || "");
    const info = $apis.requestInfo(c);
    const body = info.data || {};

    const dao = $app.dao();
    const token = String(body.token || "").trim();
    const code = String(body.code || "").trim();
    if (!token || !code) return c.json(400, { success: false, code: "VALIDATION", message: "token and code are required." });

    const links = dao.findRecordsByFilter(
        "capa_external_links",
        "token = {:t} && code = {:c} && status = 'ACTIVE'",
        "",
        1,
        0,
        { t: token, c: code }
    ) || [];
    if (!links || !links.length) return c.json(404, { success: false, code: "NOT_FOUND", message: "External CAPA link not found." });
    const link = links[0];
    const nowMs = Date.now();
    const expMs = new Date(String(link.get("expires_at") || "").trim().replace(" ", "T")).getTime();
    if (!isFinite(expMs) || expMs < nowMs) {
        link.set("status", "EXPIRED");
        dao.saveRecord(link);
        return c.json(409, { success: false, code: "LINK_EXPIRED", message: "External CAPA link has expired." });
    }

    if (action === "open") {
        const submissions = Number(link.get("submissions") || 0);
        const maxSubmissions = Number(link.get("max_submissions") || 0);
        const scope = {
            id: link.id,
            capaId: String(link.get("capa_id") || ""),
            section: String(link.get("section") || ""),
            token: token,
            code: code,
            status: String(link.get("status") || "ACTIVE"),
            expiresAt: String(link.get("expires_at") || ""),
            maxSubmissions: maxSubmissions,
            submissions: submissions,
            recipientName: String(link.get("recipient_name") || ""),
            recipientEmail: String(link.get("recipient_email") || ""),
            organization: String(link.get("organization") || ""),
            permissions: String(link.get("permissions") || "")
        };
        return c.json(200, { success: true, item: scope });
    }

    if (action === "upload") {
        const dataBase64 = String(body.dataBase64 || "");
        if (!dataBase64) return c.json(400, { success: false, code: "VALIDATION", message: "dataBase64 required." });
        const kind = String(body.kind || "misc").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "misc";
        const stamp = new Date(Date.now() + 19800000).toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
        const filename = String(body.filename || (kind + "-" + stamp + ".jpg")).slice(0, 120);
        const mimeType = String(body.mimeType || "image/jpeg");
        const driveUrl = String($os.getenv("MEDIA_UPLOAD_URL") || "").trim() || "https://script.google.com/macros/s/AKfycbyrBPHtMXmZ3jBvJheLgI5oai4Ls1lc1a-eHr2CsIci2tI70A3-nXqVSdNMpIF0xp-03w/exec";
        const driveToken = String($os.getenv("MEDIA_UPLOAD_TOKEN") || "").trim() || "fo-drive-7Q2m9Xk4Lp8Vr3Tn6Ws1Bc5Hd0Zg";
        const resp = $http.send({
            method: "POST",
            url: driveUrl,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: driveToken, action: "upload", dataBase64: dataBase64, kind: kind, filename: filename, mimeType: mimeType }),
            timeout: 90
        });
        let j = resp.json || null;
        if (!j) { try { j = JSON.parse(String(resp.raw || "")); } catch (e) { j = null; } }
        if (!j || !j.success || !j.url) {
            return c.json(502, { success: false, code: "UPLOAD_FAILED", message: "Drive upload failed." });
        }
        return c.json(200, { success: true, url: String(j.url || ""), fileId: String(j.fileId || ""), openUrl: String(j.openUrl || ""), provider: "drive" });
    }

    if (action === "submit") {
        const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
        if (!Object.keys(payload).length) return c.json(400, { success: false, code: "VALIDATION", message: "payload required." });
        const submissions = Number(link.get("submissions") || 0) + 1;
        link.set("submissions", submissions);
        const maxSubmissions = Number(link.get("max_submissions") || 0);
        if (maxSubmissions && submissions >= maxSubmissions) link.set("status", "USED");
        dao.saveRecord(link);
        const response = new Record(dao.findCollectionByNameOrId("capa_external_responses"));
        response.set("company_id", String(link.get("company_id") || ""));
        response.set("hub_id", String(link.get("hub_id") || ""));
        response.set("capa_id", String(link.get("capa_id") || ""));
        response.set("link_id", link.id);
        response.set("section", String(link.get("section") || ""));
        response.set("responder_name", String(link.get("recipient_name") || ""));
        response.set("organization", String(link.get("organization") || ""));
        response.set("payload", JSON.stringify(payload));
        if (body.documents) {
          if (Array.isArray(body.documents)) {
            const docs = body.documents.map((d) => String(d && d.url ? d.url : d || ""));
            response.set("documents", JSON.stringify(docs));
          }
        }
        response.set("submitted_at", new Date().toISOString());
        response.set("status", "SUBMITTED");
        try { dao.saveRecord(response); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        return c.json(200, { success: true, item: { linkId: link.id, responseId: response.id, status: "SUBMITTED", submissions: submissions } });
    }

    return c.json(404, { success: false, code: "NOT_FOUND", message: "Unknown external CAPA action." });
});
