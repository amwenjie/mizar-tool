export default function hello(req, res) {
    res.json({
        message: "hello from mizar server api",
        time: new Date().toISOString(),
    });
}
