export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return res.status(400).json({
        message: first?.message || 'Invalid request input',
      });
    }
    req.body = parsed.data;
    next();
  };
}
