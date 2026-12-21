const CPP_PARAM_TYPES = {
  int: 'int',
  long: 'long long',
  double: 'double',
  string: 'string',
  bool: 'bool',
  'int[]': 'vector<int>&',
  'string[]': 'vector<string>&',
  'int[][]': 'vector<vector<int>>&',
  'char[]': 'vector<char>&',
};

const CPP_RETURN_TYPES = {
  int: 'int',
  long: 'long long',
  double: 'double',
  string: 'string',
  bool: 'bool',
  'int[]': 'vector<int>',
  'string[]': 'vector<string>',
  'int[][]': 'vector<vector<int>>',
  'char[]': 'vector<char>',
};

const CPP_LOCAL_TYPES = {
  int: 'int',
  long: 'long long',
  double: 'double',
  string: 'string',
  bool: 'bool',
  'int[]': 'vector<int>',
  'string[]': 'vector<string>',
  'int[][]': 'vector<vector<int>>',
  'char[]': 'vector<char>',
};

const CPP_EXTRACTORS = {
  int: 'asInt',
  long: 'asLong',
  double: 'asDouble',
  string: 'asString',
  bool: 'asBool',
  'int[]': 'asIntVec',
  'string[]': 'asStrVec',
  'int[][]': 'asIntMat',
  'char[]': 'asCharVec',
};

export const languageId = 54;

export function generateStarterCode({ functionName, params, returnType }) {
  const paramSig = params
    .map((p) => `${CPP_PARAM_TYPES[p.type]} ${p.name}`)
    .join(', ');
  const retSig = CPP_RETURN_TYPES[returnType];

  return `class Solution {
public:
    ${retSig} ${functionName}(${paramSig}) {
        
    }
};
`;
}

export function buildHarness({ userCode, functionName, params, returnType }) {
  const localBindings = params
    .map(
      (p, idx) =>
        `            ${CPP_LOCAL_TYPES[p.type]} __arg${idx} = __gl::${CPP_EXTRACTORS[p.type]}(__tc.obj.at(${JSON.stringify(p.name)}));`
    )
    .join('\n');
  const argList = params.map((_, idx) => `__arg${idx}`).join(', ');
  const retType = CPP_RETURN_TYPES[returnType];

  return `#include <bits/stdc++.h>
using namespace std;

${userCode}

namespace __gl {
struct JVal {
    enum Type { JNULL, JBOOL, JNUM, JSTR, JARR, JOBJ } type = JNULL;
    bool b = false;
    double d = 0;
    long long i = 0;
    bool isFloat = false;
    string s;
    vector<JVal> arr;
    map<string, JVal> obj;
};

struct Parser {
    const string& src;
    size_t pos = 0;
    Parser(const string& s) : src(s) {}
    void skipWs() {
        while (pos < src.size() && isspace((unsigned char)src[pos])) pos++;
    }
    JVal parse() {
        skipWs();
        if (pos >= src.size()) throw runtime_error("Unexpected EOF");
        char c = src[pos];
        if (c == '{') return parseObj();
        if (c == '[') return parseArr();
        if (c == '"') { JVal v; v.type = JVal::JSTR; v.s = parseStr(); return v; }
        if (c == 't' || c == 'f') {
            JVal v; v.type = JVal::JBOOL;
            if (src.compare(pos, 4, "true") == 0) { v.b = true; pos += 4; return v; }
            if (src.compare(pos, 5, "false") == 0) { v.b = false; pos += 5; return v; }
            throw runtime_error("Invalid bool");
        }
        if (c == 'n' && src.compare(pos, 4, "null") == 0) { pos += 4; return JVal(); }
        return parseNum();
    }
    string parseStr() {
        pos++;
        string out;
        while (pos < src.size()) {
            char c = src[pos++];
            if (c == '"') return out;
            if (c == '\\\\' && pos < src.size()) {
                char e = src[pos++];
                if (e == '"' || e == '\\\\' || e == '/') out.push_back(e);
                else if (e == 'b') out.push_back('\\b');
                else if (e == 'f') out.push_back('\\f');
                else if (e == 'n') out.push_back('\\n');
                else if (e == 'r') out.push_back('\\r');
                else if (e == 't') out.push_back('\\t');
                else if (e == 'u' && pos + 4 <= src.size()) {
                    unsigned int cp = stoul(src.substr(pos, 4), nullptr, 16);
                    pos += 4;
                    out.push_back((char)cp);
                }
            } else {
                out.push_back(c);
            }
        }
        throw runtime_error("Unterminated string");
    }
    JVal parseNum() {
        size_t start = pos;
        if (src[pos] == '-') pos++;
        while (pos < src.size() && isdigit((unsigned char)src[pos])) pos++;
        bool flt = false;
        if (pos < src.size() && src[pos] == '.') {
            flt = true; pos++;
            while (pos < src.size() && isdigit((unsigned char)src[pos])) pos++;
        }
        if (pos < src.size() && (src[pos] == 'e' || src[pos] == 'E')) {
            flt = true; pos++;
            if (pos < src.size() && (src[pos] == '+' || src[pos] == '-')) pos++;
            while (pos < src.size() && isdigit((unsigned char)src[pos])) pos++;
        }
        string tok = src.substr(start, pos - start);
        JVal v; v.type = JVal::JNUM; v.isFloat = flt;
        if (flt) { v.d = stod(tok); v.i = (long long)v.d; }
        else { v.i = stoll(tok); v.d = (double)v.i; }
        return v;
    }
    JVal parseArr() {
        pos++;
        JVal v; v.type = JVal::JARR;
        skipWs();
        if (pos < src.size() && src[pos] == ']') { pos++; return v; }
        while (pos < src.size()) {
            v.arr.push_back(parse());
            skipWs();
            if (pos < src.size() && src[pos] == ',') { pos++; continue; }
            if (pos < src.size() && src[pos] == ']') { pos++; return v; }
            throw runtime_error("Expected , or ]");
        }
        throw runtime_error("Unterminated array");
    }
    JVal parseObj() {
        pos++;
        JVal v; v.type = JVal::JOBJ;
        skipWs();
        if (pos < src.size() && src[pos] == '}') { pos++; return v; }
        while (pos < src.size()) {
            skipWs();
            string key = parseStr();
            skipWs();
            if (pos >= src.size() || src[pos] != ':') throw runtime_error("Expected :");
            pos++;
            v.obj[key] = parse();
            skipWs();
            if (pos < src.size() && src[pos] == ',') { pos++; continue; }
            if (pos < src.size() && src[pos] == '}') { pos++; return v; }
            throw runtime_error("Expected , or }");
        }
        throw runtime_error("Unterminated object");
    }
};

int asInt(const JVal& v) { return (int)v.i; }
long long asLong(const JVal& v) { return v.i; }
double asDouble(const JVal& v) { return v.d; }
string asString(const JVal& v) { return v.s; }
bool asBool(const JVal& v) { return v.b; }
vector<int> asIntVec(const JVal& v) {
    vector<int> r; r.reserve(v.arr.size());
    for (const auto& x : v.arr) r.push_back((int)x.i);
    return r;
}
vector<string> asStrVec(const JVal& v) {
    vector<string> r; r.reserve(v.arr.size());
    for (const auto& x : v.arr) r.push_back(x.s);
    return r;
}
vector<vector<int>> asIntMat(const JVal& v) {
    vector<vector<int>> r; r.reserve(v.arr.size());
    for (const auto& x : v.arr) r.push_back(asIntVec(x));
    return r;
}
vector<char> asCharVec(const JVal& v) {
    vector<char> r; r.reserve(v.arr.size());
    for (const auto& x : v.arr) r.push_back(x.s.empty() ? '\\0' : x.s[0]);
    return r;
}

string esc(const string& s) {
    string o = "\\"";
    for (unsigned char c : s) {
        if (c == '"') o += "\\\\\\"";
        else if (c == '\\\\') o += "\\\\\\\\";
        else if (c == '\\b') o += "\\\\b";
        else if (c == '\\f') o += "\\\\f";
        else if (c == '\\n') o += "\\\\n";
        else if (c == '\\r') o += "\\\\r";
        else if (c == '\\t') o += "\\\\t";
        else if (c < 0x20) {
            char buf[8]; snprintf(buf, sizeof(buf), "\\\\u%04x", c); o += buf;
        } else o.push_back((char)c);
    }
    o.push_back('"');
    return o;
}

string toJson(int v) { return to_string(v); }
string toJson(long long v) { return to_string(v); }
string toJson(double v) {
    if (!isfinite(v)) return "null";
    ostringstream oss; oss << setprecision(12) << v; return oss.str();
}
string toJson(bool v) { return v ? "true" : "false"; }
string toJson(const string& v) { return esc(v); }
string toJson(const vector<int>& v) {
    string o = "[";
    for (size_t i = 0; i < v.size(); i++) { if (i) o += ","; o += to_string(v[i]); }
    return o + "]";
}
string toJson(const vector<string>& v) {
    string o = "[";
    for (size_t i = 0; i < v.size(); i++) { if (i) o += ","; o += esc(v[i]); }
    return o + "]";
}
string toJson(const vector<vector<int>>& v) {
    string o = "[";
    for (size_t i = 0; i < v.size(); i++) { if (i) o += ","; o += toJson(v[i]); }
    return o + "]";
}
string toJson(const vector<char>& v) {
    string o = "[";
    for (size_t i = 0; i < v.size(); i++) { if (i) o += ","; o += esc(string(1, v[i])); }
    return o + "]";
}
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    ostringstream __inbuf;
    __inbuf << cin.rdbuf();
    string __raw = __inbuf.str();
    __gl::Parser __parser(__raw);
    __gl::JVal __cases = __parser.parse();

    streambuf* __origBuf = cout.rdbuf();
    for (size_t __i = 0; __i < __cases.arr.size(); __i++) {
        const auto& __tc = __cases.arr[__i];
        ostringstream __cap;
        cout.rdbuf(__cap.rdbuf());
        auto __t0 = chrono::steady_clock::now();
        bool __ok = true;
        string __outJson = "null";
        string __err;
        try {
${localBindings}
            Solution __sol;
            ${retType} __res = __sol.${functionName}(${argList});
            __outJson = __gl::toJson(__res);
        } catch (const exception& __e) {
            __ok = false;
            __err = __e.what();
        } catch (...) {
            __ok = false;
            __err = "Unknown runtime exception";
        }
        double __ms = round(chrono::duration<double, milli>(chrono::steady_clock::now() - __t0).count() * 100.0) / 100.0;
        cout.rdbuf(__origBuf);
        string __stdoutStr = __cap.str();
        while (!__stdoutStr.empty() && __stdoutStr.back() == '\\n') __stdoutStr.pop_back();
        cout << "__GL_CASE__{"
             << "\\"index\\":" << __i
             << ",\\"ok\\":" << (__ok ? "true" : "false")
             << ",\\"output\\":" << __outJson
             << ",\\"stdout\\":" << __gl::esc(__stdoutStr)
             << ",\\"runtimeMs\\":" << __ms
             << ",\\"error\\":" << __gl::esc(__err)
             << "}\\n" << flush;
    }
    return 0;
}
`;
}
