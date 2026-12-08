const { checkConfigValue, getConfig } = require("../../configHelper.cjs");

checkConfigValue("seo.enabled");
checkConfigValue("seo.title");
checkConfigValue("seo.description");
checkConfigValue("seo.image");

function seoTagsMiddleware(app) {
  app.use((req, res, next) => {
    const seoConfig = getConfig().seo;

    if (!seoConfig.enabled) return next();

    if (
      typeof seoConfig.title !== "string" ||
      typeof seoConfig.description !== "string" ||
      typeof seoConfig.image !== "string"
    ) {
      throw new TypeError(
        "[seoTagsMiddleware] seo.title, seo.description and seo.image must be strings",
      );
    }

    const url = req.originalUrl;
    const seoTags = {
      title: seoConfig.title,
      description: seoConfig.description,
      "og:title": seoConfig.title,
      "og:description": seoConfig.description,
      "og:image": seoConfig.image,
      "og:url": url,
    };

    res.set("title", seoTags.title);
    res.set("description", seoTags.description);
    res.set("url", url);
    res.set("seoTags", JSON.stringify(seoTags));

    next();
  });

  console.log("\n\t[npm-package-nodejs-utils-lda] [seoTagsMiddleware] loaded!");
  return app;
}

module.exports = seoTagsMiddleware;
