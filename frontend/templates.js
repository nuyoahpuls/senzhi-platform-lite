// 每个业务的 HTML 片段保存在 pages/ 对应的文件中。
const templates = new Map();
const loading = new Map();

async function loadGroup(group) {
  const response = await fetch(new URL(`./pages/${group}.html`, import.meta.url));
  if (!response.ok) throw Error("无法读取页面模板：" + group);
  const source = await response.text();
  // 保留表格行、下拉选项和属性的原始 HTML，绑定数据后由所在页面一次解析。
  const blocks = source.matchAll(
    /<template\s+id\s*=\s*["']([\w-]+)["']\s*>([\s\S]*?)<\/template\s*>/g,
  );
  let count = 0;
  for (const [, name, markup] of blocks) {
    templates.set(
      group + "/" + name,
      markup
        .replace(/^\s*\r?\n|\r?\n\s*$/g, "")
        .replace(/>\r?\n[ \t]*</g, "><"),
    );
    count++;
  }
  if (!count) throw Error("页面模板为空：" + group);
}

export function loadTemplates(...groups) {
  return Promise.all(
    groups.map((group) => {
      if (!loading.has(group)) {
        loading.set(
          group,
          loadGroup(group).catch((error) => {
            loading.delete(group);
            throw error;
          }),
        );
      }
      return loading.get(group);
    }),
  );
}

// 插入的文字和属性由调用处的 html() 转义；列表和按钮可使用已经渲染好的 HTML。
export function renderTemplate(key, values = {}) {
  const markup = templates.get(key);
  if (markup === undefined) throw Error("未加载页面模板：" + key);
  return markup
    .replace(/^\s*\r?\n|\r?\n\s*$/g, "")
    .replace(/\{\{(\w+)\}\}/g, (_, field) => {
      if (!Object.prototype.hasOwnProperty.call(values, field))
        throw Error(key + " 缺少字段 " + field);
      return String(values[field]);
    });
}
