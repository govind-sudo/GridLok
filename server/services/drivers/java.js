const JAVA_TYPES = {
  int: 'int',
  long: 'long',
  double: 'double',
  string: 'String',
  bool: 'boolean',
  'int[]': 'int[]',
  'string[]': 'String[]',
  'int[][]': 'int[][]',
  'char[]': 'char[]',
};

const JAVA_EXTRACTORS = {
  int: 'asInt',
  long: 'asLong',
  double: 'asDouble',
  string: 'asString',
  bool: 'asBool',
  'int[]': 'asIntArr',
  'string[]': 'asStrArr',
  'int[][]': 'asIntMat',
  'char[]': 'asCharArr',
};

export const languageId = 62;

export function generateStarterCode({ functionName, params, returnType }) {
  const paramSig = params
    .map((p) => `${JAVA_TYPES[p.type]} ${p.name}`)
    .join(', ');
  const retSig = JAVA_TYPES[returnType];

  return `class Solution {
    public ${retSig} ${functionName}(${paramSig}) {
        
    }
}
`;
}

export function buildHarness({ userCode, functionName, params, returnType }) {
  const normalizedUserCode = userCode.replace(
    /\bpublic\s+class\s+Solution\b/,
    'class Solution'
  );
  const localBindings = params
    .map(
      (p, idx) =>
        `                ${JAVA_TYPES[p.type]} __arg${idx} = ${JAVA_EXTRACTORS[p.type]}(__tc.get(${JSON.stringify(p.name)}));`
    )
    .join('\n');
  const argList = params.map((_, idx) => `__arg${idx}`).join(', ');
  const retType = JAVA_TYPES[returnType];

  return `import java.util.*;
import java.io.*;

${normalizedUserCode}

public class Main {
    static class JParser {
        final String s;
        int p = 0;
        JParser(String s) { this.s = s; }
        void ws() { while (p < s.length() && Character.isWhitespace(s.charAt(p))) p++; }
        Object parse() {
            ws();
            char c = s.charAt(p);
            if (c == '{') return obj();
            if (c == '[') return arr();
            if (c == '"') return str();
            if (c == 't') { p += 4; return Boolean.TRUE; }
            if (c == 'f') { p += 5; return Boolean.FALSE; }
            if (c == 'n') { p += 4; return null; }
            return num();
        }
        String str() {
            p++;
            StringBuilder sb = new StringBuilder();
            while (p < s.length()) {
                char c = s.charAt(p++);
                if (c == '"') return sb.toString();
                if (c == '\\\\') {
                    char e = s.charAt(p++);
                    if (e == '"' || e == '\\\\' || e == '/') sb.append(e);
                    else if (e == 'b') sb.append('\\b');
                    else if (e == 'f') sb.append('\\f');
                    else if (e == 'n') sb.append('\\n');
                    else if (e == 'r') sb.append('\\r');
                    else if (e == 't') sb.append('\\t');
                    else if (e == 'u') {
                        sb.append((char) Integer.parseInt(s.substring(p, p + 4), 16));
                        p += 4;
                    }
                } else sb.append(c);
            }
            throw new RuntimeException("Unterminated string");
        }
        Number num() {
            int st = p;
            if (s.charAt(p) == '-') p++;
            while (p < s.length() && Character.isDigit(s.charAt(p))) p++;
            boolean flt = false;
            if (p < s.length() && s.charAt(p) == '.') {
                flt = true; p++;
                while (p < s.length() && Character.isDigit(s.charAt(p))) p++;
            }
            if (p < s.length() && (s.charAt(p) == 'e' || s.charAt(p) == 'E')) {
                flt = true; p++;
                if (p < s.length() && (s.charAt(p) == '+' || s.charAt(p) == '-')) p++;
                while (p < s.length() && Character.isDigit(s.charAt(p))) p++;
            }
            String tok = s.substring(st, p);
            return flt ? Double.parseDouble(tok) : Long.parseLong(tok);
        }
        List<Object> arr() {
            p++;
            List<Object> list = new ArrayList<>();
            ws();
            if (s.charAt(p) == ']') { p++; return list; }
            while (true) {
                list.add(parse());
                ws();
                if (s.charAt(p) == ',') { p++; continue; }
                if (s.charAt(p) == ']') { p++; return list; }
                throw new RuntimeException("Expected , or ]");
            }
        }
        Map<String, Object> obj() {
            p++;
            Map<String, Object> map = new LinkedHashMap<>();
            ws();
            if (s.charAt(p) == '}') { p++; return map; }
            while (true) {
                ws();
                String k = str();
                ws();
                p++;
                map.put(k, parse());
                ws();
                if (s.charAt(p) == ',') { p++; continue; }
                if (s.charAt(p) == '}') { p++; return map; }
                throw new RuntimeException("Expected , or }");
            }
        }
    }

    static int asInt(Object o) { return ((Number) o).intValue(); }
    static long asLong(Object o) { return ((Number) o).longValue(); }
    static double asDouble(Object o) { return ((Number) o).doubleValue(); }
    static String asString(Object o) { return (String) o; }
    static boolean asBool(Object o) { return (Boolean) o; }
    @SuppressWarnings("unchecked")
    static int[] asIntArr(Object o) {
        List<Object> l = (List<Object>) o;
        int[] a = new int[l.size()];
        for (int i = 0; i < l.size(); i++) a[i] = ((Number) l.get(i)).intValue();
        return a;
    }
    @SuppressWarnings("unchecked")
    static String[] asStrArr(Object o) {
        List<Object> l = (List<Object>) o;
        String[] a = new String[l.size()];
        for (int i = 0; i < l.size(); i++) a[i] = (String) l.get(i);
        return a;
    }
    @SuppressWarnings("unchecked")
    static int[][] asIntMat(Object o) {
        List<Object> l = (List<Object>) o;
        int[][] a = new int[l.size()][];
        for (int i = 0; i < l.size(); i++) a[i] = asIntArr(l.get(i));
        return a;
    }
    @SuppressWarnings("unchecked")
    static char[] asCharArr(Object o) {
        List<Object> l = (List<Object>) o;
        char[] a = new char[l.size()];
        for (int i = 0; i < l.size(); i++) {
            String s = (String) l.get(i);
            a[i] = s.isEmpty() ? '\\0' : s.charAt(0);
        }
        return a;
    }

    static String esc(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"') sb.append("\\\\\\"");
            else if (c == '\\\\') sb.append("\\\\\\\\");
            else if (c == '\\b') sb.append("\\\\b");
            else if (c == '\\f') sb.append("\\\\f");
            else if (c == '\\n') sb.append("\\\\n");
            else if (c == '\\r') sb.append("\\\\r");
            else if (c == '\\t') sb.append("\\\\t");
            else if (c < 0x20) sb.append(String.format("\\\\u%04x", (int) c));
            else sb.append(c);
        }
        sb.append('"');
        return sb.toString();
    }

    static String toJson(int v) { return Integer.toString(v); }
    static String toJson(long v) { return Long.toString(v); }
    static String toJson(double v) { return Double.isFinite(v) ? Double.toString(v) : "null"; }
    static String toJson(boolean v) { return Boolean.toString(v); }
    static String toJson(String v) { return esc(v); }
    static String toJson(int[] v) {
        if (v == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) { if (i > 0) sb.append(","); sb.append(v[i]); }
        return sb.append("]").toString();
    }
    static String toJson(String[] v) {
        if (v == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) { if (i > 0) sb.append(","); sb.append(esc(v[i])); }
        return sb.append("]").toString();
    }
    static String toJson(int[][] v) {
        if (v == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) { if (i > 0) sb.append(","); sb.append(toJson(v[i])); }
        return sb.append("]").toString();
    }
    static String toJson(char[] v) {
        if (v == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) { if (i > 0) sb.append(","); sb.append(esc(String.valueOf(v[i]))); }
        return sb.append("]").toString();
    }

    @SuppressWarnings("unchecked")
    public static void main(String[] args) throws Exception {
        ByteArrayOutputStream __baos = new ByteArrayOutputStream();
        byte[] __buf = new byte[4096];
        int __len;
        while ((__len = System.in.read(__buf)) != -1) {
            __baos.write(__buf, 0, __len);
        }
        String __raw = __baos.toString("UTF-8");
        List<Object> __cases = (List<Object>) new JParser(__raw).parse();
        PrintStream __origOut = System.out;

        for (int __i = 0; __i < __cases.size(); __i++) {
            Map<String, Object> __tc = (Map<String, Object>) __cases.get(__i);
            ByteArrayOutputStream __cap = new ByteArrayOutputStream();
            System.setOut(new PrintStream(__cap, true, "UTF-8"));
            long __t0 = System.nanoTime();
            boolean __ok = true;
            String __outJson = "null";
            String __err = "";
            try {
${localBindings}
                Solution __sol = new Solution();
                ${retType} __res = __sol.${functionName}(${argList});
                __outJson = toJson(__res);
            } catch (Throwable __e) {
                __ok = false;
                __err = __e.getClass().getSimpleName() + (__e.getMessage() != null ? ": " + __e.getMessage() : "");
            }
            double __ms = Math.round(((System.nanoTime() - __t0) / 1_000_000.0) * 100.0) / 100.0;
            System.setOut(__origOut);
            String __stdoutStr = __cap.toString("UTF-8").replaceAll("[\\r\\n]+$", "");
            __origOut.println("__GL_CASE__{\\"index\\":" + __i
                + ",\\"ok\\":" + __ok
                + ",\\"output\\":" + __outJson
                + ",\\"stdout\\":" + esc(__stdoutStr)
                + ",\\"runtimeMs\\":" + __ms
                + ",\\"error\\":" + esc(__err)
                + "}");
            __origOut.flush();
        }
    }
}
`;
}
